"""Background worker: fan-out queued workspace announcement broadcasts."""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from core_api.broker import enqueue_notification_deliver, enqueue_telegram_send_message
from core_api.models import (
    AnnouncementDelivery,
    Notification,
    User,
    UserIdentity,
    WorkspaceAnnouncement,
)
from core_api.realtime import publish_notification_created
from core_api.services.web_push import send_push_for_notification

logger = logging.getLogger("core-api.broadcast")

PROVIDER_TELEGRAM = "telegram"
TG_TEXT_LIMIT = 4000


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _empty_stats() -> dict[str, int]:
    return {
        "total": 0,
        "inbox": 0,
        "email": 0,
        "telegram": 0,
        "errors": 0,
        "skipped": 0,
    }


def _telegram_text(title: str, body: str) -> str:
    text = f"{title.strip()}\n\n{body.strip()}".strip()
    if len(text) <= TG_TEXT_LIMIT:
        return text
    return text[: TG_TEXT_LIMIT - 1] + "…"


async def _claim_delivery(
    db: AsyncSession,
    *,
    announcement_id: int,
    user_id: int,
    channel: str,
) -> bool:
    """Insert delivery row; False if already delivered (dedupe)."""
    async with db.begin_nested():
        existing = await db.execute(
            select(AnnouncementDelivery.id).where(
                AnnouncementDelivery.announcement_id == announcement_id,
                AnnouncementDelivery.user_id == user_id,
                AnnouncementDelivery.channel == channel,
            )
        )
        if existing.scalar_one_or_none() is not None:
            return False
        db.add(
            AnnouncementDelivery(
                announcement_id=announcement_id,
                user_id=user_id,
                channel=channel,
                created_at=_utcnow(),
            )
        )
        try:
            await db.flush()
        except IntegrityError:
            return False
    return True


async def _deliver_inbox_and_email(
    db: AsyncSession,
    *,
    announcement: WorkspaceAnnouncement,
    user: User,
    stats: dict[str, int],
) -> None:
    want_inbox = announcement.deliver_inbox
    want_email = announcement.deliver_email and user.marketing_opt_in
    if announcement.deliver_email and not user.marketing_opt_in:
        stats["skipped"] += 1
    if not want_inbox and not want_email:
        return

    inbox_ok = False
    email_ok = False
    if want_inbox:
        inbox_ok = await _claim_delivery(
            db,
            announcement_id=announcement.id,
            user_id=user.id,
            channel="inbox",
        )
        if not inbox_ok:
            stats["skipped"] += 1
    if want_email:
        email_ok = await _claim_delivery(
            db,
            announcement_id=announcement.id,
            user_id=user.id,
            channel="email",
        )
        if not email_ok:
            stats["skipped"] += 1

    if not inbox_ok and not email_ok:
        return

    payload: dict[str, Any] = {
        "announcement_id": announcement.id,
        "email": user.email,
        "title": announcement.title,
        "body": announcement.body,
        "kind": "announcement_broadcast" if email_ok else "news",
        "severity": announcement.severity,
    }
    notification = Notification(
        user_id=user.id,
        kind="news",
        title=announcement.title,
        body=announcement.body,
        invite_id=None,
        payload=payload,
        is_read=not inbox_ok,
        created_at=_utcnow(),
    )
    db.add(notification)
    await db.flush()

    deliver_kind = "announcement_broadcast" if email_ok else "news"
    await enqueue_notification_deliver(
        db,
        notification_id=notification.id,
        user_id=user.id,
        kind=deliver_kind,
        payload=payload,
    )
    if inbox_ok:
        stats["inbox"] += 1
        try:
            await publish_notification_created(
                user.id, notification_id=notification.id
            )
            await send_push_for_notification(
                db, user_id=user.id, notification_id=notification.id
            )
        except Exception:  # noqa: BLE001
            logger.exception(
                "broadcast_push_failed announcement_id=%s user_id=%s",
                announcement.id,
                user.id,
            )
            stats["errors"] += 1
    if email_ok:
        stats["email"] += 1


async def _deliver_telegram(
    db: AsyncSession,
    *,
    announcement: WorkspaceAnnouncement,
    user: User,
    identity: UserIdentity | None,
    stats: dict[str, int],
) -> None:
    if identity is None:
        stats["skipped"] += 1
        return
    if not await _claim_delivery(
        db,
        announcement_id=announcement.id,
        user_id=user.id,
        channel="telegram",
    ):
        stats["skipped"] += 1
        return
    try:
        chat_id = int(identity.provider_user_id)
    except (TypeError, ValueError):
        stats["errors"] += 1
        return
    await enqueue_telegram_send_message(
        db,
        chat_id=chat_id,
        text=_telegram_text(announcement.title, announcement.body),
    )
    stats["telegram"] += 1


async def process_announcement_broadcast(
    db: AsyncSession,
    announcement: WorkspaceAnnouncement,
    *,
    batch_size: int = 100,
) -> dict[str, int]:
    """Fan-out one queued announcement to active users. Returns stats."""
    stats = _empty_stats()
    announcement_id = announcement.id
    announcement.broadcast_status = "sending"
    announcement.broadcast_started_at = _utcnow()
    announcement.broadcast_stats = dict(stats)
    await db.commit()

    offset = 0
    try:
        while True:
            result = await db.execute(
                select(User)
                .where(User.is_active.is_(True), User.status == "active")
                .order_by(User.id.asc())
                .offset(offset)
                .limit(batch_size)
            )
            users = list(result.scalars().all())
            if not users:
                break

            row = await db.get(WorkspaceAnnouncement, announcement_id)
            if row is None:
                return stats
            announcement = row

            tg_map: dict[int, UserIdentity] = {}
            if announcement.deliver_telegram:
                tg_result = await db.execute(
                    select(UserIdentity).where(
                        UserIdentity.provider == PROVIDER_TELEGRAM,
                        UserIdentity.user_id.in_([u.id for u in users]),
                    )
                )
                for identity in tg_result.scalars().all():
                    tg_map[identity.user_id] = identity

            for user in users:
                stats["total"] += 1
                try:
                    if announcement.deliver_inbox or announcement.deliver_email:
                        await _deliver_inbox_and_email(
                            db,
                            announcement=announcement,
                            user=user,
                            stats=stats,
                        )
                    if announcement.deliver_telegram:
                        await _deliver_telegram(
                            db,
                            announcement=announcement,
                            user=user,
                            identity=tg_map.get(user.id),
                            stats=stats,
                        )
                except Exception:  # noqa: BLE001
                    logger.exception(
                        "broadcast_user_failed announcement_id=%s user_id=%s",
                        announcement_id,
                        user.id,
                    )
                    stats["errors"] += 1

            await db.commit()
            offset += batch_size

        row = await db.get(WorkspaceAnnouncement, announcement_id)
        if row is not None:
            row.broadcast_status = "sent"
            row.broadcast_finished_at = _utcnow()
            row.broadcast_stats = dict(stats)
            await db.commit()
    except Exception:  # noqa: BLE001
        logger.exception("broadcast_failed announcement_id=%s", announcement_id)
        await db.rollback()
        row = await db.get(WorkspaceAnnouncement, announcement_id)
        if row is not None:
            row.broadcast_status = "failed"
            row.broadcast_finished_at = _utcnow()
            row.broadcast_stats = dict(stats)
            await db.commit()
        raise

    return stats


async def process_one_queued(
    session_factory: async_sessionmaker[AsyncSession],
    *,
    batch_size: int,
) -> bool:
    """Claim and process one queued announcement. Returns True if work done."""
    async with session_factory() as db:
        result = await db.execute(
            select(WorkspaceAnnouncement)
            .where(WorkspaceAnnouncement.broadcast_status == "queued")
            .order_by(WorkspaceAnnouncement.id.asc())
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        announcement = result.scalar_one_or_none()
        if announcement is None:
            return False
        await process_announcement_broadcast(
            db, announcement, batch_size=batch_size
        )
        return True


async def start_broadcast_worker(
    session_factory: async_sessionmaker[AsyncSession],
    *,
    poll_seconds: float = 2.0,
    batch_size: int = 100,
) -> tuple[asyncio.Event, asyncio.Task[None]]:
    """Poll for queued broadcasts until stop event is set."""
    stop = asyncio.Event()

    async def _loop() -> None:
        while not stop.is_set():
            try:
                worked = await process_one_queued(
                    session_factory, batch_size=batch_size
                )
            except Exception:  # noqa: BLE001
                logger.exception("broadcast_worker_tick_failed")
                worked = False
            try:
                await asyncio.wait_for(
                    stop.wait(),
                    timeout=0.05 if worked else poll_seconds,
                )
            except TimeoutError:
                continue

    task = asyncio.create_task(_loop(), name="announcement-broadcast-worker")
    return stop, task
