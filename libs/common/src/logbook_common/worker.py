"""Helpers for broker-backed worker services."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable
from typing import Any

from aio_pika.abc import AbstractIncomingMessage

from logbook_common.broker import BrokerSupervisor
from logbook_common.messaging import (
    BrokerTopology,
    MessageHandler,
    publish_event,
    start_consumer,
)

logger = logging.getLogger("logbook.worker")

HandlerFactory = Callable[[BrokerTopology], MessageHandler]


def correlation_of(data: dict[str, Any]) -> str | None:
    """Extract correlation_id from a command envelope."""
    correlation_id = data.get("correlation_id")
    return str(correlation_id) if correlation_id is not None else None


async def publish_action_done(
    topology: BrokerTopology,
    *,
    service_name: str,
    action: str,
    payload: dict[str, Any],
    correlation_id: str | None,
) -> dict[str, Any]:
    """Publish `{service}.{action}.done` on `logbook.events`."""
    return await publish_event(
        topology,
        routing_key=f"{service_name}.{action}.done",
        action=f"{action}.done",
        payload=payload,
        source=service_name,
        correlation_id=correlation_id,
    )


async def publish_action_failed(
    topology: BrokerTopology,
    *,
    service_name: str,
    action: str,
    payload: dict[str, Any],
    correlation_id: str | None,
) -> dict[str, Any]:
    """Publish `{service}.{action}.failed` for unknown/unsupported actions."""
    return await publish_event(
        topology,
        routing_key=f"{service_name}.{action}.failed",
        action=f"{action}.failed",
        payload=payload,
        source=service_name,
        correlation_id=correlation_id,
    )


def default_handler_factory(service_name: str) -> HandlerFactory:
    """Build echo handler factory used by stub workers."""

    def factory(topology: BrokerTopology) -> MessageHandler:
        async def _default_handler(
            data: dict[str, Any],
            message: AbstractIncomingMessage,
        ) -> None:
            action = str(data.get("action", "unknown"))
            corr = correlation_of(data)
            logger.info(
                "command_received service=%s action=%s correlation_id=%s "
                "routing_key=%s",
                service_name,
                action,
                corr,
                message.routing_key,
            )
            await publish_action_done(
                topology,
                service_name=service_name,
                action=action,
                payload={
                    "accepted": True,
                    "echo": data.get("payload", {}),
                },
                correlation_id=corr,
            )

        return _default_handler

    return factory


async def boot_worker(
    *,
    service_name: str,
    rabbitmq_url: str,
    handler: MessageHandler | None = None,
    handler_factory: HandlerFactory | None = None,
) -> BrokerSupervisor:
    """Start a reconnecting broker supervisor and consume this service's queue.

    Prefer ``handler_factory`` when the handler needs the live topology
    (publish results). Plain ``handler`` is only for static callables.
    """
    factory = handler_factory
    if factory is None and handler is not None:

        def _static(_topology: BrokerTopology) -> MessageHandler:
            assert handler is not None
            return handler

        factory = _static
    if factory is None:
        factory = default_handler_factory(service_name)

    async def _on_ready(topology: BrokerTopology) -> None:
        await start_consumer(topology, service_name, factory(topology))

    supervisor = BrokerSupervisor(
        rabbitmq_url,
        on_ready=_on_ready,
        prefetch_count=1,
    )
    await supervisor.start()
    for _ in range(20):
        if supervisor.connected:
            break
        await asyncio.sleep(0.25)
    return supervisor


async def shutdown_worker(
    topology_or_supervisor: BrokerTopology | BrokerSupervisor | None,
) -> None:
    """Close broker supervisor or raw topology."""
    if topology_or_supervisor is None:
        return
    if isinstance(topology_or_supervisor, BrokerSupervisor):
        await topology_or_supervisor.stop()
        return
    await topology_or_supervisor.connection.close()
