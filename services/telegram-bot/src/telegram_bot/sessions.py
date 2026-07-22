"""Redis-backed user session storage for Telegram bot."""

from __future__ import annotations

import json
import logging
from typing import Any

import redis.asyncio as aioredis

logger = logging.getLogger("telegram_bot.sessions")

KEY_PREFIX = "lb:tg:user"
DEFAULT_TTL = 60 * 60 * 24 * 30  # 30 days


class UserSessions:
    """Redis-backed multi-user session store.

    Each chat_id maps to a JSON object::

        {
            "access_token": "...",
            "refresh_token": "...",
            "ws_id": 1,
            "email": "user@example.com",
            "lang": "ru",
            "report_type": 1,
        }
    """

    def __init__(self, redis_url: str) -> None:
        self._redis: aioredis.Redis | None = None
        self._redis_url = redis_url

    async def _client(self) -> aioredis.Redis:
        if self._redis is None:
            self._redis = aioredis.from_url(self._redis_url, decode_responses=True)
        return self._redis

    async def close(self) -> None:
        if self._redis is not None:
            await self._redis.aclose()
            self._redis = None

    def _key(self, chat_id: int) -> str:
        return f"{KEY_PREFIX}:{chat_id}"

    async def get(self, chat_id: int) -> dict[str, Any] | None:
        """Get session data for a chat_id, or None."""
        try:
            r = await self._client()
            raw = await r.get(self._key(chat_id))
            if raw is None:
                return None
            data = json.loads(raw)
            return data if isinstance(data, dict) else None
        except Exception:
            logger.exception("session_get_failed chat_id=%s", chat_id)
            return None

    async def save(self, chat_id: int, data: dict[str, Any]) -> None:
        """Save or update session data."""
        try:
            r = await self._client()
            await r.set(
                self._key(chat_id),
                json.dumps(data, ensure_ascii=False),
                ex=DEFAULT_TTL,
            )
        except Exception:
            logger.exception("session_save_failed chat_id=%s", chat_id)

    async def delete(self, chat_id: int) -> None:
        """Remove session for a chat_id."""
        try:
            r = await self._client()
            await r.delete(self._key(chat_id))
        except Exception:
            logger.exception("session_delete_failed chat_id=%s", chat_id)

    async def get_token(self, chat_id: int) -> str | None:
        """Shortcut: return access_token or None."""
        user = await self.get(chat_id)
        return user.get("access_token") if user else None

    async def get_ws_id(self, chat_id: int) -> int | None:
        """Shortcut: return workspace_id or None."""
        user = await self.get(chat_id)
        return user.get("ws_id") if user else None
