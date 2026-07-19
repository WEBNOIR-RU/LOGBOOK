"""RabbitMQ topology and helpers for LOGBOOK services.

Architecture rule: services talk to each other only through the broker.
HTTP is reserved for external clients (via api-gateway) and local /health.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any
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

logger = logging.getLogger("logbook.messaging")

COMMANDS_EXCHANGE = "logbook.commands"
EVENTS_EXCHANGE = "logbook.events"

# Queue per worker service (bind to commands exchange by routing key)
SERVICE_QUEUES: dict[str, str] = {
    "transcription": "transcription.commands",
    "llm": "llm.commands",
    "notifications": "notifications.commands",
    "telegram-bot": "telegram_bot.commands",
}

MessageHandler = Callable[[dict[str, Any], AbstractIncomingMessage], Awaitable[None]]


@dataclass(slots=True)
class BrokerTopology:
    """Opened connection with declared exchanges."""

    connection: AbstractRobustConnection
    channel: AbstractChannel
    commands: AbstractExchange
    events: AbstractExchange


async def connect_broker(
    rabbitmq_url: str,
    *,
    attempts: int = 10,
    delay_seconds: float = 2.0,
) -> BrokerTopology:
    """Connect and declare shared topic exchanges (with startup retries)."""
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            connection = await aio_pika.connect_robust(rabbitmq_url)
            channel = await connection.channel()
            await channel.set_qos(prefetch_count=16)

            commands = await channel.declare_exchange(
                COMMANDS_EXCHANGE,
                ExchangeType.TOPIC,
                durable=True,
            )
            events = await channel.declare_exchange(
                EVENTS_EXCHANGE,
                ExchangeType.TOPIC,
                durable=True,
            )
            return BrokerTopology(
                connection=connection,
                channel=channel,
                commands=commands,
                events=events,
            )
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


async def declare_service_queue(
    topology: BrokerTopology,
    service_name: str,
) -> AbstractQueue:
    """Declare durable command queue bound to `logbook.commands`."""
    queue_name = SERVICE_QUEUES.get(service_name)
    if queue_name is None:
        msg = f"Unknown service for queue binding: {service_name}"
        raise ValueError(msg)

    queue = await topology.channel.declare_queue(queue_name, durable=True)
    # service-specific + broadcast
    await queue.bind(topology.commands, routing_key=f"{service_name}.#")
    await queue.bind(topology.commands, routing_key="broadcast.#")
    return queue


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


async def publish_command(
    topology: BrokerTopology,
    *,
    routing_key: str,
    action: str,
    payload: dict[str, Any] | None = None,
    source: str = "api-gateway",
    correlation_id: str | None = None,
) -> dict[str, Any]:
    """Publish a command to `logbook.commands`."""
    envelope = build_envelope(
        action=action,
        payload=payload,
        correlation_id=correlation_id,
        source=source,
    )
    body = json.dumps(envelope, ensure_ascii=False).encode("utf-8")
    message = aio_pika.Message(
        body=body,
        content_type="application/json",
        delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
        correlation_id=envelope["correlation_id"],
        type=action,
    )
    await topology.commands.publish(message, routing_key=routing_key)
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
) -> dict[str, Any]:
    """Publish an event to `logbook.events`."""
    envelope = build_envelope(
        action=action,
        payload=payload,
        correlation_id=correlation_id,
        source=source,
    )
    body = json.dumps(envelope, ensure_ascii=False).encode("utf-8")
    message = aio_pika.Message(
        body=body,
        content_type="application/json",
        delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
        correlation_id=envelope["correlation_id"],
        type=action,
    )
    await topology.events.publish(message, routing_key=routing_key)
    logger.info(
        "event_published routing_key=%s action=%s correlation_id=%s",
        routing_key,
        action,
        envelope["correlation_id"],
    )
    return envelope


async def start_consumer(
    topology: BrokerTopology,
    service_name: str,
    handler: MessageHandler,
) -> AbstractQueue:
    """Bind service queue and start consuming commands."""
    queue = await declare_service_queue(topology, service_name)

    async def _on_message(message: AbstractIncomingMessage) -> None:
        async with message.process(requeue=False):
            try:
                data = json.loads(message.body.decode("utf-8"))
                if not isinstance(data, dict):
                    logger.warning("invalid_message_body service=%s", service_name)
                    return
                await handler(data, message)
            except Exception:  # noqa: BLE001
                logger.exception(
                    "handler_failed service=%s routing_key=%s",
                    service_name,
                    message.routing_key,
                )

    await queue.consume(_on_message)
    logger.info("consumer_started service=%s queue=%s", service_name, queue.name)
    return queue
