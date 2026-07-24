"""RabbitMQ topology and helpers for LOGBOOK services.

Architecture rule: services talk to each other only through the broker.
HTTP is reserved for external clients (via api-gateway) and local /health.

Reliability guarantees:
- durable topic exchanges + durable command/event queues (declared on every
  ``connect_broker``, including api-gateway)
- persistent messages (delivery_mode=2)
- publisher confirms on a dedicated publish channel
- ``mandatory=True`` — unroutable publishes raise ``UnroutableError``
- consumer ACK only after successful handler
- retries via ``x-retry-count`` header (not ``redelivered``); then DLQ
- separate consume vs publish channels
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse
from uuid import uuid4

import aio_pika
from aio_pika import ExchangeType
from aio_pika.abc import (
    AbstractChannel,
    AbstractExchange,
    AbstractIncomingMessage,
    AbstractQueue,
    AbstractRobustConnection,
)
from aio_pika.exceptions import DeliveryError

logger = logging.getLogger("logbook.messaging")

COMMANDS_EXCHANGE = "logbook.commands"
EVENTS_EXCHANGE = "logbook.events"
COMMANDS_DLX = "logbook.commands.dlx"
EVENTS_DLX = "logbook.events.dlx"

# Durable inbox for all worker completion / failure events (retained even if
# core-api is temporarily down).
PLATFORM_EVENTS_QUEUE = "platform.events"
PLATFORM_EVENTS_DLQ = "platform.events.dlq"

# Telegram bot observes document readiness via API; must NOT share
# ``platform.events`` with core-api (competing consumers steal messages).
TELEGRAM_BOT_EVENTS_QUEUE = "telegram_bot.events"
TELEGRAM_BOT_EVENTS_DLQ = "telegram_bot.events.dlq"

# Queue per worker service (bind to commands exchange by routing key)
SERVICE_QUEUES: dict[str, str] = {
    "transcription": "transcription.commands",
    "llm": "llm.commands",
    "notifications": "notifications.commands",
    "telegram-bot": "telegram_bot.commands",
}

DEFAULT_HEARTBEAT_SECONDS = 30
DEFAULT_MAX_RETRIES = 3
RETRY_HEADER = "x-retry-count"

MessageHandler = Callable[[dict[str, Any], AbstractIncomingMessage], Awaitable[None]]


class TransientBrokerError(Exception):
    """Raised by handlers for retryable failures (timeouts, 5xx, etc.)."""


class UnroutableError(RuntimeError):
    """Published message was not routed to any queue (mandatory return)."""


@dataclass(slots=True)
class BrokerTopology:
    """Opened connection with separate consume / publish channels."""

    connection: AbstractRobustConnection
    consume_channel: AbstractChannel
    publish_channel: AbstractChannel
    commands: AbstractExchange
    events: AbstractExchange
    commands_dlx: AbstractExchange
    events_dlx: AbstractExchange
    max_retries: int = DEFAULT_MAX_RETRIES
    # Back-compat alias used by older call sites / tests
    channel: AbstractChannel = field(init=False)

    def __post_init__(self) -> None:
        object.__setattr__(self, "channel", self.consume_channel)


def with_broker_query_params(
    rabbitmq_url: str,
    *,
    heartbeat: int = DEFAULT_HEARTBEAT_SECONDS,
) -> str:
    """Ensure AMQP URL has heartbeat (and keeps existing query params)."""
    parsed = urlparse(rabbitmq_url)
    query = dict(parse_qsl(parsed.query, keep_blank_values=True))
    query.setdefault("heartbeat", str(heartbeat))
    return urlunparse(parsed._replace(query=urlencode(query)))


async def connect_broker(
    rabbitmq_url: str,
    *,
    attempts: int = 10,
    delay_seconds: float = 2.0,
    prefetch_count: int = 1,
    max_retries: int = DEFAULT_MAX_RETRIES,
    heartbeat: int = DEFAULT_HEARTBEAT_SECONDS,
) -> BrokerTopology:
    """Connect, declare full topology, enable publisher confirms."""
    url = with_broker_query_params(rabbitmq_url, heartbeat=heartbeat)
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            connection = await aio_pika.connect_robust(url)
            consume_channel = await connection.channel()
            await consume_channel.set_qos(prefetch_count=prefetch_count)
            publish_channel = await connection.channel(publisher_confirms=True)

            commands = await publish_channel.declare_exchange(
                COMMANDS_EXCHANGE,
                ExchangeType.TOPIC,
                durable=True,
            )
            events = await publish_channel.declare_exchange(
                EVENTS_EXCHANGE,
                ExchangeType.TOPIC,
                durable=True,
            )
            commands_dlx = await publish_channel.declare_exchange(
                COMMANDS_DLX,
                ExchangeType.TOPIC,
                durable=True,
            )
            events_dlx = await publish_channel.declare_exchange(
                EVENTS_DLX,
                ExchangeType.TOPIC,
                durable=True,
            )

            topology = BrokerTopology(
                connection=connection,
                consume_channel=consume_channel,
                publish_channel=publish_channel,
                commands=commands,
                events=events,
                commands_dlx=commands_dlx,
                events_dlx=events_dlx,
                max_retries=max_retries,
            )
            await ensure_command_topology(topology)
            await ensure_events_topology(topology)
            logger.info(
                "rabbitmq_connected prefetch=%s max_retries=%s heartbeat=%s",
                prefetch_count,
                max_retries,
                heartbeat,
            )
            return topology
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            logger.warning(
                "rabbitmq_connect_retry attempt=%s/%s error=%s",
                attempt,
                attempts,
                exc,
            )
            await asyncio.sleep(delay_seconds)

    assert last_error is not None
    raise last_error


def dead_letter_queue_name(queue_name: str) -> str:
    """Name of the durable DLQ paired with a command/event queue."""
    if queue_name.endswith(".dlq"):
        return queue_name
    return f"{queue_name}.dlq"


def retry_count_of(headers: Mapping[str, Any] | None) -> int:
    """Read ``x-retry-count`` from AMQP headers."""
    if not headers:
        return 0
    raw = headers.get(RETRY_HEADER, 0)
    try:
        return int(raw)
    except (TypeError, ValueError):
        return 0


async def ensure_command_topology(topology: BrokerTopology) -> None:
    """Declare durable command queues + DLQs for every known worker service."""
    for service_name, queue_name in SERVICE_QUEUES.items():
        await _declare_command_queue(topology, service_name, queue_name)


async def ensure_events_topology(topology: BrokerTopology) -> None:
    """Declare durable platform result queue so ``*.done`` / ``*.failed`` are kept.

    Bindings cover worker completion events. Safe / idempotent.
    """
    channel = topology.publish_channel
    dlq = await channel.declare_queue(PLATFORM_EVENTS_DLQ, durable=True)
    await dlq.bind(topology.events_dlx, routing_key="#")

    queue = await channel.declare_queue(
        PLATFORM_EVENTS_QUEUE,
        durable=True,
        arguments={"x-dead-letter-exchange": EVENTS_DLX},
    )
    # worker.action.done / worker.action.failed
    await queue.bind(topology.events, routing_key="*.*.done")
    await queue.bind(topology.events, routing_key="*.*.failed")
    await queue.bind(topology.events, routing_key="#")

    bot_dlq = await channel.declare_queue(TELEGRAM_BOT_EVENTS_DLQ, durable=True)
    await bot_dlq.bind(topology.events_dlx, routing_key="llm.generate_report.*")

    bot_queue = await channel.declare_queue(
        TELEGRAM_BOT_EVENTS_QUEUE,
        durable=True,
        arguments={"x-dead-letter-exchange": EVENTS_DLX},
    )
    # Bot only needs final report events (transcription is persisted by core-api).
    await bot_queue.bind(topology.events, routing_key="llm.generate_report.done")
    await bot_queue.bind(topology.events, routing_key="llm.generate_report.failed")


async def _declare_command_queue(
    topology: BrokerTopology,
    service_name: str,
    queue_name: str,
) -> AbstractQueue:
    """Declare one durable command queue with dead-lettering."""
    channel = topology.publish_channel
    dlq_name = dead_letter_queue_name(queue_name)
    dlq = await channel.declare_queue(dlq_name, durable=True)
    await dlq.bind(topology.commands_dlx, routing_key=f"{service_name}.#")

    queue = await channel.declare_queue(
        queue_name,
        durable=True,
        arguments={"x-dead-letter-exchange": COMMANDS_DLX},
    )
    await queue.bind(topology.commands, routing_key=f"{service_name}.#")
    await queue.bind(topology.commands, routing_key="broadcast.#")
    return queue


async def declare_service_queue(
    topology: BrokerTopology,
    service_name: str,
) -> AbstractQueue:
    """Declare durable command queue bound to `logbook.commands`."""
    queue_name = SERVICE_QUEUES.get(service_name)
    if queue_name is None:
        msg = f"Unknown service for queue binding: {service_name}"
        raise ValueError(msg)
    return await _declare_command_queue(topology, service_name, queue_name)


def build_envelope(
    *,
    action: str,
    payload: dict[str, Any] | None = None,
    correlation_id: str | None = None,
    source: str = "api-gateway",
) -> dict[str, Any]:
    """Build a standard command/event envelope."""
    return {
        "id": str(uuid4()),
        "correlation_id": correlation_id or str(uuid4()),
        "action": action,
        "source": source,
        "payload": payload or {},
    }


async def _publish(
    exchange: AbstractExchange,
    *,
    routing_key: str,
    body: bytes,
    correlation_id: str,
    message_type: str,
    kind: str,
    headers: dict[str, Any] | None = None,
) -> None:
    """Publish a persistent mandatory message; raise on nack / unroutable."""
    msg_headers: dict[str, Any] = {"x-logbook-kind": kind}
    if headers:
        msg_headers.update(headers)
    message = aio_pika.Message(
        body=body,
        content_type="application/json",
        delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
        correlation_id=correlation_id,
        type=message_type,
        headers=msg_headers,
    )
    try:
        await exchange.publish(message, routing_key=routing_key, mandatory=True)
    except DeliveryError as exc:
        raise UnroutableError(
            f"unroutable {kind} routing_key={routing_key}: {exc}",
        ) from exc


async def publish_command(
    topology: BrokerTopology,
    *,
    routing_key: str,
    action: str,
    payload: dict[str, Any] | None = None,
    source: str = "api-gateway",
    correlation_id: str | None = None,
    headers: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Publish a persistent command (confirms + mandatory)."""
    envelope = build_envelope(
        action=action,
        payload=payload,
        correlation_id=correlation_id,
        source=source,
    )
    body = json.dumps(envelope, ensure_ascii=False).encode("utf-8")
    await _publish(
        topology.commands,
        routing_key=routing_key,
        body=body,
        correlation_id=envelope["correlation_id"],
        message_type=action,
        kind="command",
        headers=headers,
    )
    logger.info(
        "command_published routing_key=%s action=%s correlation_id=%s",
        routing_key,
        action,
        envelope["correlation_id"],
    )
    return envelope


async def publish_event(
    topology: BrokerTopology,
    *,
    routing_key: str,
    action: str,
    payload: dict[str, Any] | None = None,
    source: str,
    correlation_id: str | None = None,
    headers: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Publish a persistent event (confirms + mandatory → platform.events)."""
    envelope = build_envelope(
        action=action,
        payload=payload,
        correlation_id=correlation_id,
        source=source,
    )
    body = json.dumps(envelope, ensure_ascii=False).encode("utf-8")
    await _publish(
        topology.events,
        routing_key=routing_key,
        body=body,
        correlation_id=envelope["correlation_id"],
        message_type=action,
        kind="event",
        headers=headers,
    )
    logger.info(
        "event_published routing_key=%s action=%s correlation_id=%s",
        routing_key,
        action,
        envelope["correlation_id"],
    )
    return envelope


async def _requeue_with_retry(
    topology: BrokerTopology,
    message: AbstractIncomingMessage,
    *,
    exchange: AbstractExchange,
    next_retry: int,
) -> None:
    """Republish the same body with incremented retry header, then ACK original."""
    routing_key = message.routing_key or ""
    headers = dict(message.headers or {})
    headers[RETRY_HEADER] = next_retry
    await _publish(
        exchange,
        routing_key=routing_key,
        body=message.body,
        correlation_id=str(message.correlation_id or uuid4()),
        message_type=str(message.type or "retry"),
        kind=str((message.headers or {}).get("x-logbook-kind", "command")),
        headers=headers,
    )
    logger.warning(
        "message_requeued routing_key=%s retry=%s/%s",
        routing_key,
        next_retry,
        topology.max_retries,
    )


async def _consume_queue(
    topology: BrokerTopology,
    queue: AbstractQueue,
    *,
    label: str,
    handler: MessageHandler,
    retry_exchange: AbstractExchange,
) -> None:
    """Consume with x-retry-count retries, then dead-letter via nack."""

    async def _on_message(message: AbstractIncomingMessage) -> None:
        async with message.process(requeue=False):
            try:
                data = json.loads(message.body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                logger.warning(
                    "invalid_message_json label=%s routing_key=%s",
                    label,
                    message.routing_key,
                )
                return

            if not isinstance(data, dict):
                logger.warning(
                    "invalid_message_body label=%s routing_key=%s",
                    label,
                    message.routing_key,
                )
                return

            try:
                await handler(data, message)
            except TransientBrokerError as exc:
                current = retry_count_of(message.headers)
                if current < topology.max_retries:
                    await _requeue_with_retry(
                        topology,
                        message,
                        exchange=retry_exchange,
                        next_retry=current + 1,
                    )
                    return
                logger.error(
                    "retries_exhausted label=%s routing_key=%s retries=%s error=%s",
                    label,
                    message.routing_key,
                    current,
                    exc,
                )
                raise
            except Exception:
                current = retry_count_of(message.headers)
                if current < topology.max_retries:
                    logger.exception(
                        "handler_failed_will_retry label=%s routing_key=%s retry=%s/%s",
                        label,
                        message.routing_key,
                        current + 1,
                        topology.max_retries,
                    )
                    await _requeue_with_retry(
                        topology,
                        message,
                        exchange=retry_exchange,
                        next_retry=current + 1,
                    )
                    return
                logger.exception(
                    "handler_failed_dead_letter label=%s routing_key=%s retries=%s",
                    label,
                    message.routing_key,
                    current,
                )
                raise

    await queue.consume(_on_message)


async def start_consumer(
    topology: BrokerTopology,
    service_name: str,
    handler: MessageHandler,
) -> AbstractQueue:
    """Bind service command queue on the consume channel and start consuming."""
    queue_name = SERVICE_QUEUES.get(service_name)
    if queue_name is None:
        msg = f"Unknown service for queue binding: {service_name}"
        raise ValueError(msg)

    # Ensure topology exists, then open the same queue on the consume channel.
    await declare_service_queue(topology, service_name)
    queue = await topology.consume_channel.declare_queue(
        queue_name,
        durable=True,
        arguments={"x-dead-letter-exchange": COMMANDS_DLX},
    )
    await _consume_queue(
        topology,
        queue,
        label=service_name,
        handler=handler,
        retry_exchange=topology.commands,
    )
    logger.info("consumer_started service=%s queue=%s", service_name, queue.name)
    return queue


async def start_events_consumer(
    topology: BrokerTopology,
    *,
    queue_name: str = PLATFORM_EVENTS_QUEUE,
    binding_keys: list[str] | None = None,
    handler: MessageHandler,
) -> AbstractQueue:
    """Consume durable platform (or custom) events queue."""
    keys = binding_keys or ["*.*.done", "*.*.failed", "#"]
    await ensure_events_topology(topology)

    queue = await topology.consume_channel.declare_queue(
        queue_name,
        durable=True,
        arguments={"x-dead-letter-exchange": EVENTS_DLX},
    )
    if queue_name not in (PLATFORM_EVENTS_QUEUE, TELEGRAM_BOT_EVENTS_QUEUE):
        for key in keys:
            await queue.bind(topology.events, routing_key=key)

    await _consume_queue(
        topology,
        queue,
        label=queue_name,
        handler=handler,
        retry_exchange=topology.events,
    )
    logger.info(
        "events_consumer_started queue=%s bindings=%s",
        queue_name,
        keys,
    )
    return queue
