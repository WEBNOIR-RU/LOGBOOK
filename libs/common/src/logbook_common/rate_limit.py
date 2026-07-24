"""Simple Redis (or in-memory) fixed-window rate limiter."""

from __future__ import annotations

import time
from collections import defaultdict
from threading import Lock
from typing import Protocol

from fastapi import HTTPException, status


class RedisLike(Protocol):
    """Minimal async Redis surface used by the limiter."""

    async def incr(self, name: str) -> int: ...

    async def expire(self, name: str, time: int) -> bool: ...


_memory_hits: dict[str, list[float]] = defaultdict(list)
_memory_lock = Lock()


async def enforce_rate_limit(
    *,
    key: str,
    limit: int,
    window_seconds: int,
    redis: RedisLike | None = None,
    detail: str = "Слишком много запросов. Подождите и попробуйте снова.",
) -> None:
    """Raise HTTP 429 when ``key`` exceeds ``limit`` hits in ``window_seconds``.

    Prefers Redis when provided; falls back to process-local memory (dev/tests).
    """
    if limit <= 0 or window_seconds <= 0:
        return

    if redis is not None:
        count = await redis.incr(key)
        if count == 1:
            await redis.expire(key, window_seconds)
        if count > limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=detail,
            )
        return

    now = time.monotonic()
    cutoff = now - window_seconds
    with _memory_lock:
        hits = [ts for ts in _memory_hits[key] if ts >= cutoff]
        if len(hits) >= limit:
            _memory_hits[key] = hits
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=detail,
            )
        hits.append(now)
        _memory_hits[key] = hits


def reset_memory_rate_limits() -> None:
    """Clear in-memory buckets (tests only)."""
    with _memory_lock:
        _memory_hits.clear()
