"""Session helpers: device labels, revocation, JWT session id."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.models import UserSession


def session_id_from_payload(payload: dict[str, Any]) -> int | None:
    """Extract ``sid`` claim from a decoded JWT payload."""
    sid = payload.get("sid")
    if isinstance(sid, int):
        return sid
    if isinstance(sid, str) and sid.isdigit():
        return int(sid)
    return None


def format_device_label(user_agent: str | None) -> str:
    """Turn a raw User-Agent into a short human-readable device label."""
    if not user_agent or not user_agent.strip():
        return "Неизвестное устройство"

    ua = user_agent.lower()

    if "iphone" in ua:
        platform = "iPhone"
    elif "ipad" in ua:
        platform = "iPad"
    elif "android" in ua:
        platform = "Android"
    elif "mac os" in ua or "macintosh" in ua:
        platform = "macOS"
    elif "windows" in ua:
        platform = "Windows"
    elif "linux" in ua:
        platform = "Linux"
    else:
        platform = "Браузер"

    if "edg/" in ua or "edge/" in ua:
        browser = "Edge"
    elif "firefox/" in ua:
        browser = "Firefox"
    elif "chrome/" in ua or "crios/" in ua:
        browser = "Chrome"
    elif "safari/" in ua and "chrome/" not in ua:
        browser = "Safari"
    elif "opr/" in ua or "opera" in ua:
        browser = "Opera"
    else:
        browser = platform
        platform = "устройство"

    return f"{browser} · {platform}"


async def deactivate_user_sessions(
    db: AsyncSession,
    *,
    user_id: int,
    except_session_id: int | None = None,
) -> int:
    """Deactivate active sessions; optionally keep one session alive."""
    stmt = (
        update(UserSession)
        .where(
            UserSession.user_id == user_id,
            UserSession.is_active.is_(True),
        )
        .values(is_active=False)
    )
    if except_session_id is not None:
        stmt = stmt.where(UserSession.id != except_session_id)
    result = await db.execute(stmt)
    rowcount = getattr(result, "rowcount", 0)
    return int(rowcount or 0)


async def deactivate_session(
    db: AsyncSession,
    *,
    user_id: int,
    session_id: int,
) -> UserSession | None:
    """Deactivate a single session owned by the user."""
    result = await db.execute(
        select(UserSession).where(
            UserSession.id == session_id,
            UserSession.user_id == user_id,
            UserSession.is_active.is_(True),
        )
    )
    session = result.scalar_one_or_none()
    if session is None:
        return None
    session.is_active = False
    return session
