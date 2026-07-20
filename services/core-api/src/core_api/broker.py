"""RabbitMQ publish helpers for core-api (best-effort after commit)."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import Request
from logbook_common.messaging import BrokerTopology, publish_command

logger = logging.getLogger("core-api.broker")


def broker_from_request(request: Request) -> BrokerTopology | None:
    """Return live broker topology from app state, if connected."""
    return getattr(request.app.state, "broker", None)


async def enqueue_notification_deliver(
    request: Request,
    *,
    notification_id: int,
    user_id: int,
    kind: str,
    payload: dict[str, Any] | None = None,
) -> None:
    """Publish ``notifications.deliver``; never raise to the HTTP caller."""
    topology = broker_from_request(request)
    if topology is None:
        logger.warning(
            "notification_deliver_skipped reason=broker_unavailable notification_id=%s",
            notification_id,
        )
        return

    body: dict[str, Any] = {
        "notification_id": notification_id,
        "user_id": user_id,
        "kind": kind,
    }
    if payload:
        body.update(payload)

    try:
        await publish_command(
            topology,
            routing_key="notifications.deliver",
            action="deliver",
            payload=body,
            source="core-api",
        )
    except Exception:  # noqa: BLE001
        logger.exception(
            "notification_deliver_publish_failed notification_id=%s",
            notification_id,
        )
