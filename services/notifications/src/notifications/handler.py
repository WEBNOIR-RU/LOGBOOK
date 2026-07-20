"""RabbitMQ command handlers for notifications delivery."""

from __future__ import annotations

import logging
from typing import Any

from aio_pika.abc import AbstractIncomingMessage
from logbook_common.messaging import BrokerTopology
from logbook_common.worker import (
    correlation_of,
    publish_action_done,
    publish_action_failed,
)

from notifications.settings import Settings

logger = logging.getLogger("notifications.handler")


def make_handler(
    topology: BrokerTopology,
    settings: Settings,
) -> Any:
    """Build an async command handler bound to broker + settings."""

    async def handle(
        data: dict[str, Any],
        message: AbstractIncomingMessage,
    ) -> None:
        action = str(data.get("action", "unknown"))
        corr = correlation_of(data)
        payload = data.get("payload")
        if not isinstance(payload, dict):
            payload = {}

        logger.info(
            "command_received action=%s correlation_id=%s routing_key=%s",
            action,
            corr,
            message.routing_key,
        )

        if action == "ping":
            await publish_action_done(
                topology,
                service_name=settings.service_name,
                action=action,
                payload={"accepted": True, "echo": payload},
                correlation_id=corr,
            )
            return

        if action == "deliver":
            # Inbox row is already persisted by core-api.
            # Hook for email / Telegram / push later.
            notification_id = payload.get("notification_id")
            user_id = payload.get("user_id")
            kind = payload.get("kind")
            logger.info(
                "notification_deliver notification_id=%s user_id=%s kind=%s",
                notification_id,
                user_id,
                kind,
            )
            await publish_action_done(
                topology,
                service_name=settings.service_name,
                action=action,
                payload={
                    "ok": True,
                    "notification_id": notification_id,
                    "delivered_channels": ["in_app"],
                },
                correlation_id=corr,
            )
            return

        await publish_action_failed(
            topology,
            service_name=settings.service_name,
            action=action,
            payload={
                "ok": False,
                "error": f"unsupported action: {action}",
            },
            correlation_id=corr,
        )

    return handle
