"""Simple Redis (or in-memory) fixed-window rate limiter."""

from __future__ import annotations

import asyncio
import time
from collections import defaultdict
from threading import Lock
from typing import Any

_REDIS_OP_TIMEOUT_SECONDS = 0.25

_memory_hits: dict[str, list[float]] = defaultdict(list)
_memory_lock = Lock()


class RateLimitExceeded(Exception):
    """Raised when a rate limit bucket is exhausted."""

    def __init__(self, detail: str) -> None:
        self.detail = detail
        super().__init__(detail)


def _memory_enforce(key: str, limit: int, window_seconds: int, detail: str) -> None:
    now = time.monotonic()
    cutoff = now - window_seconds
    with _memory_lock:
        hits = [ts for ts in _memory_hits[key] if ts >= cutoff]
        if len(hits) >= limit:
            _memory_hits[key] = hits
            raise RateLimitExceeded(detail)
        hits.append(now)
        _memory_hits[key] = hits


async def enforce_rate_limit(
    *,
    key: str,
    limit: int,
    window_seconds: int,
    redis: Any | None = None,
    detail: str = "Слишком много запросов. Подождите и попробуйте снова.",
) -> None:
    """Raise ``RateLimitExceeded`` when ``key`` exceeds ``limit`` in the window.

    Prefers Redis when provided; falls back to process-local memory on Redis
    errors/timeouts (dev/tests without a broker) or when ``redis`` is ``None``.
    """
    if limit <= 0 or window_seconds <= 0:
        return

    if redis is not None:
        try:

            async def _hit() -> int:
                count = int(await redis.incr(key))
                if count == 1:
                    await redis.expire(key, window_seconds)
                return count

            count = await asyncio.wait_for(
                _hit(),
                timeout=_REDIS_OP_TIMEOUT_SECONDS,
            )
            if count > limit:
                raise RateLimitExceeded(detail)
            return
        except RateLimitExceeded:
            raise
        except Exception:  # noqa: BLE001 — Redis down / slow / missing
            pass

    _memory_enforce(key, limit, window_seconds, detail)


def reset_memory_rate_limits() -> None:
    """Clear in-memory buckets (tests only)."""
    with _memory_lock:
        _memory_hits.clear()
