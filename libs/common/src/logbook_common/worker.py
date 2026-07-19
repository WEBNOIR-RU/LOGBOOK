"""Helpers for broker-backed worker services."""

from __future__ import annotations

import logging
from typing import Any

from aio_pika.abc import AbstractIncomingMessage

from logbook_common.messaging import (
    BrokerTopology,
    MessageHandler,
    connect_broker,
    publish_event,
    start_consumer,
)

logger = logging.getLogger("logbook.worker")


async def boot_worker(
    *,
    service_name: str,
    rabbitmq_url: str,
    handler: MessageHandler | None = None,
) -> BrokerTopology | None:
    """Connect to RabbitMQ and start consuming this service's command queue."""
    try:
        topology = await connect_broker(rabbitmq_url)
    except Exception:  # noqa: BLE001
        logger.exception("rabbitmq_unavailable service=%s", service_name)
        return None

    async def _default_handler(
        data: dict[str, Any],
        message: AbstractIncomingMessage,
    ) -> None:
        action = str(data.get("action", "unknown"))
        correlation_id = data.get("correlation_id")
        corr = str(correlation_id) if correlation_id is not None else None
        logger.info(
            "command_received service=%s action=%s correlation_id=%s routing_key=%s",
            service_name,
            action,
            corr,
            message.routing_key,
        )
        await publish_event(
            topology,
            routing_key=f"{service_name}.{action}.done",
            action=f"{action}.done",
            payload={
                "accepted": True,
                "echo": data.get("payload", {}),
            },
            source=service_name,
            correlation_id=corr,
        )

    await start_consumer(topology, service_name, handler or _default_handler)
    return topology


async def shutdown_worker(topology: BrokerTopology | None) -> None:
    """Close broker connection if present."""
    if topology is None:
        return
    await topology.connection.close()
