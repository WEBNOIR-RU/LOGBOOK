"""RabbitMQ command handlers for telegram-bot."""

from __future__ import annotations

import logging
from collections.abc import Callable, Awaitable
from typing import Any

from aio_pika.abc import AbstractIncomingMessage
from logbook_common.messaging import BrokerTopology
from logbook_common.worker import (
    correlation_of,
    publish_action_done,
    publish_action_failed,
)

logger = logging.getLogger("telegram_bot.handler")

SendMessageFunc = Callable[[int, str], Awaitable[None]]

# Injected by main.py after TelegramBot is started
_send_message_impl: SendMessageFunc | None = None


def set_send_message_impl(impl: SendMessageFunc) -> None:
    """Register the bot's send_message callback so the handler can use it."""
    global _send_message_impl
    _send_message_impl = impl


def make_handler(
    topology: BrokerTopology,
    settings: Any,  # Settings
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

        if action == "send_message":
            chat_id = payload.get("chat_id")
            text = str(payload.get("text") or "")

            if not chat_id or not text:
                await publish_action_failed(
                    topology,
                    service_name=settings.service_name,
                    action=action,
                    payload={
                        "ok": False,
                        "error": "chat_id and text are required",
                    },
                    correlation_id=corr,
                )
                return

            try:
                if _send_message_impl is not None:
                    await _send_message_impl(int(chat_id), text)
                else:
                    logger.warning("send_message not available (bot not started)")
            except Exception as exc:  # noqa: BLE001
                logger.exception("send_message_failed chat_id=%s", chat_id)
                await publish_action_failed(
                    topology,
                    service_name=settings.service_name,
                    action=action,
                    payload={
                        "ok": False,
                        "error": str(exc),
                        "chat_id": chat_id,
                    },
                    correlation_id=corr,
                )
                return

            await publish_action_done(
                topology,
                service_name=settings.service_name,
                action=action,
                payload={
                    "ok": True,
                    "chat_id": chat_id,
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
