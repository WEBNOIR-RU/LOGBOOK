"""Web Push delivery helpers."""

from __future__ import annotations

import json
import logging

from pywebpush import WebPushException, webpush  # type: ignore[import-untyped]
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.models import Notification, PushSubscription
from core_api.settings import Settings, get_settings

logger = logging.getLogger(__name__)


def push_is_configured(settings: Settings | None = None) -> bool:
    """Return True when VAPID keys are available for outbound push."""
    cfg = settings or get_settings()
    return bool(cfg.vapid_public_key and cfg.vapid_private_key)


async def send_push_for_notification(
    db: AsyncSession,
    *,
    user_id: int,
    notification_id: int,
    settings: Settings | None = None,
) -> None:
    """Deliver a web push for an inbox notification (best-effort)."""
    cfg = settings or get_settings()
    if not push_is_configured(cfg):
        return

    notification = await db.get(Notification, notification_id)
    if notification is None or notification.user_id != user_id:
        return

    result = await db.execute(
        select(PushSubscription).where(PushSubscription.user_id == user_id)
    )
    subscriptions = result.scalars().all()
    if not subscriptions:
        return

    payload = json.dumps(
        {
            "title": notification.title,
            "body": notification.body,
            "url": "/",
            "tag": f"notification-{notification.id}",
        },
        ensure_ascii=False,
    )

    stale: list[PushSubscription] = []
    for row in subscriptions:
        try:
            webpush(
                subscription_info={
                    "endpoint": row.endpoint,
                    "keys": {"p256dh": row.p256dh, "auth": row.auth},
                },
                data=payload,
                vapid_private_key=cfg.vapid_private_key,
                vapid_claims={"sub": cfg.vapid_claims_email},
            )
        except WebPushException as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None)
            if status in {404, 410}:
                stale.append(row)
            logger.warning(
                "web_push_failed user_id=%s endpoint=%s status=%s",
                user_id,
                row.endpoint[:64],
                status,
            )
        except Exception:  # noqa: BLE001
            logger.exception(
                "web_push_failed user_id=%s endpoint=%s",
                user_id,
                row.endpoint[:64],
            )

    for row in stale:
        await db.delete(row)
    if stale:
        await db.commit()
