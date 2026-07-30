"""Quota and subscription expiry alerts (in-app + email via notifications)."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from core_api.broker import enqueue_notification_deliver
from core_api.db import SessionLocal
from core_api.models import Notification, Plan, User
from core_api.realtime import publish_notification_created
from core_api.services.plan_limits import (
    PLAN_EXPIRING_SOON_DAYS,
    PlanUsageSnapshot,
    is_owner_plan,
    month_window_utc,
)
from core_api.services.web_push import send_push_for_notification

logger = logging.getLogger("core_api.billing_alerts")

FREE_PLAN_ID = 1
FREE_PLAN_SLUG = "free"


def _period_key(now: datetime | None = None) -> str:
    start, _ = month_window_utc(now)
    return f"{start.year:04d}{start.month:02d}"


async def _redis_claim(key: str, *, ttl_seconds: int) -> bool:
    """Return True when this process won the dedupe lock (first claim)."""
    try:
        from core_api.realtime import get_redis_for_rate_limit

        redis = await get_redis_for_rate_limit()
        if redis is None:
            return True
        claimed = await redis.set(key, "1", nx=True, ex=max(60, ttl_seconds))
        return bool(claimed)
    except Exception:  # noqa: BLE001
        logger.exception("billing_alert_redis_claim_failed key=%s", key)
        return True


async def _persist_system_notification(
    *,
    user_id: int,
    email: str,
    title: str,
    body: str,
    kind_payload: str,
    extra: dict[str, Any] | None = None,
) -> None:
    """Commit inbox row + outbox deliver in an isolated session."""
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "email": email,
        "title": title,
        "body": body,
        "kind": kind_payload,
    }
    if extra:
        payload.update(extra)

    async with SessionLocal() as db:
        notification = Notification(
            user_id=user_id,
            kind="system",
            title=title,
            body=body,
            invite_id=None,
            payload=payload,
            is_read=False,
            created_at=now,
        )
        db.add(notification)
        await db.flush()
        await enqueue_notification_deliver(
            db,
            notification_id=notification.id,
            user_id=user_id,
            kind=kind_payload,
            payload=payload,
        )
        await db.commit()
        try:
            await publish_notification_created(user_id, notification_id=notification.id)
            await send_push_for_notification(
                db,
                user_id=user_id,
                notification_id=notification.id,
            )
        except Exception:  # noqa: BLE001
            logger.exception(
                "billing_alert_fanout_failed notification_id=%s",
                notification.id,
            )


async def maybe_notify_quota_limit_hit(
    *,
    user: User,
    limit_key: str,
    detail: str,
) -> None:
    """Email + in-app when a Free user hits a monthly quota (once per period)."""
    plan = None
    try:
        async with SessionLocal() as db:
            plan = await db.get(Plan, user.plan_id)
    except Exception:  # noqa: BLE001
        logger.exception("billing_alert_plan_lookup_failed user_id=%s", user.id)

    slug = (plan.slug if plan is not None else "").strip().lower()
    if user.plan_id != FREE_PLAN_ID and slug != FREE_PLAN_SLUG:
        return

    period = _period_key()
    redis_key = f"limit_email:{user.id}:{period}:{limit_key}"
    _, period_end = month_window_utc()
    ttl = max(
        60, int((period_end - datetime.now(UTC).replace(tzinfo=None)).total_seconds())
    )
    if not await _redis_claim(redis_key, ttl_seconds=ttl):
        return

    title = "Лимит тарифа исчерпан"
    body = detail.strip() or (
        "Вы достигли лимита бесплатного тарифа. Обновите план, чтобы продолжить."
    )
    try:
        await _persist_system_notification(
            user_id=user.id,
            email=user.email,
            title=title,
            body=body,
            kind_payload="quota_limit_hit",
            extra={"limit_key": limit_key, "period": period},
        )
    except Exception:  # noqa: BLE001
        logger.exception(
            "quota_limit_notify_failed user_id=%s limit_key=%s",
            user.id,
            limit_key,
        )


async def maybe_notify_plan_expiring(
    db: AsyncSession,
    *,
    user: User,
    snapshot: PlanUsageSnapshot,
) -> None:
    """Warn paid (non-owner) users 7 and 1 days before plan_period_end_at."""
    del db  # isolated session used below
    if is_owner_plan(plan_id=user.plan_id, plan_slug=snapshot.plan_slug):
        return
    end = snapshot.plan_period_end_at
    if end is None:
        return

    end_naive = end.replace(tzinfo=None) if end.tzinfo is not None else end
    days_left = (
        end_naive - datetime.now(UTC).replace(tzinfo=None)
    ).total_seconds() / 86400
    if days_left < 0 or days_left > PLAN_EXPIRING_SOON_DAYS:
        return

    milestone = 1 if days_left <= 1.5 else 7
    end_token = end_naive.date().isoformat()
    redis_key = f"plan_expiring:{user.id}:{end_token}:{milestone}"
    ttl = max(86_400, int(days_left * 86_400) + 86_400)
    if not await _redis_claim(redis_key, ttl_seconds=ttl):
        return

    days_label = "1 день" if milestone == 1 else "7 дней"
    title = "Подписка скоро закончится"
    body = (
        f"Ваш тариф «{snapshot.plan_title}» истекает через {days_label}. "
        "Продлите подписку, чтобы сохранить доступ к лимитам."
    )
    try:
        await _persist_system_notification(
            user_id=user.id,
            email=user.email,
            title=title,
            body=body,
            kind_payload="plan_expiring",
            extra={
                "plan_period_end_at": end.isoformat(),
                "milestone_days": milestone,
                "plan_slug": snapshot.plan_slug,
            },
        )
    except Exception:  # noqa: BLE001
        logger.exception("plan_expiring_notify_failed user_id=%s", user.id)
