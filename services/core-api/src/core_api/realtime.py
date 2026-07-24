"""User-scoped realtime events via Redis pub/sub (SSE fan-out)."""

from __future__ import annotations

import json
import logging
from typing import Any

import redis.asyncio as redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.models import Folder, FolderMember
from core_api.settings import get_settings

logger = logging.getLogger(__name__)

_redis: redis.Redis | None = None
_redis_ping_ok: bool | None = None


def user_channel(user_id: int) -> str:
    """Redis pub/sub channel for a single user."""
    return f"user:{user_id}"


async def get_redis() -> redis.Redis:
    """Return a shared async Redis client."""
    global _redis
    if _redis is None:
        settings = get_settings()
        _redis = redis.from_url(
            settings.redis_url,
            decode_responses=True,
            socket_connect_timeout=0.5,
            socket_timeout=0.5,
        )
    return _redis


async def get_redis_for_rate_limit() -> redis.Redis | None:
    """Return Redis when ping succeeds quickly; else None for memory fallback."""
    global _redis_ping_ok
    if _redis_ping_ok is False:
        return None
    try:
        import asyncio

        client = await get_redis()
        await asyncio.wait_for(client.ping(), timeout=0.2)
        _redis_ping_ok = True
        return client
    except Exception:  # noqa: BLE001
        _redis_ping_ok = False
        return None


async def close_redis() -> None:
    """Close the shared Redis client (app shutdown)."""
    global _redis, _redis_ping_ok
    if _redis is not None:
        await _redis.aclose()
        _redis = None
    _redis_ping_ok = None


async def publish_user_event(
    user_id: int,
    event_type: str,
    payload: dict[str, Any],
) -> None:
    """Publish a JSON event to one user's channel (best-effort)."""
    try:
        client = await get_redis()
        message = json.dumps({"type": event_type, "payload": payload})
        await client.publish(user_channel(user_id), message)
    except Exception:  # noqa: BLE001
        logger.exception(
            "realtime_publish_failed user_id=%s type=%s",
            user_id,
            event_type,
        )


async def publish_folder_members_changed(
    db: AsyncSession,
    folder_id: int,
    *,
    extra_user_ids: set[int] | None = None,
) -> None:
    """Notify folder members (and optional extras) that membership changed."""
    result = await db.execute(
        select(FolderMember.user_id).where(FolderMember.folder_id == folder_id)
    )
    user_ids: set[int] = {int(row[0]) for row in result.all()}
    folder = await db.get(Folder, folder_id)
    if folder is not None:
        user_ids.add(folder.owner_id)
    if extra_user_ids:
        user_ids.update(extra_user_ids)
    for uid in user_ids:
        await publish_user_event(
            uid,
            "folder.members_changed",
            {"folder_id": folder_id},
        )


async def publish_folder_pin_changed(
    user_id: int,
    *,
    folder_id: int,
    pinned: bool,
) -> None:
    """Notify the user that their folder pin state changed on another device."""
    await publish_user_event(
        user_id,
        "folder.pin_changed",
        {"folder_id": folder_id, "pinned": pinned},
    )


async def publish_document_pin_changed(
    user_id: int,
    *,
    document_id: int,
    pinned: bool,
) -> None:
    """Notify the user that their document pin state changed on another device."""
    await publish_user_event(
        user_id,
        "document.pin_changed",
        {"document_id": document_id, "pinned": pinned},
    )


async def publish_session_revoked(
    user_id: int,
    *,
    session_id: int,
) -> None:
    """Notify the user that a specific device session was revoked."""
    await publish_user_event(
        user_id,
        "session.revoked",
        {"session_id": session_id},
    )


async def publish_other_sessions_revoked(
    user_id: int,
    *,
    keep_session_id: int,
) -> None:
    """Notify the user that all sessions except one were revoked."""
    await publish_user_event(
        user_id,
        "session.revoked_others",
        {"keep_session_id": keep_session_id},
    )


async def publish_notification_created(
    user_id: int,
    *,
    notification_id: int,
) -> None:
    """Notify the user that a new inbox notification is available."""
    await publish_user_event(
        user_id,
        "notification.created",
        {"notification_id": notification_id},
    )
