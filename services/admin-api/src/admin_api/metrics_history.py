"""In-memory ring buffer for resource metric history."""

from __future__ import annotations

from collections import deque
from datetime import UTC, datetime
from threading import Lock
from typing import Any

_MAX = 48
_lock = Lock()
_history: deque[dict[str, Any]] = deque(maxlen=_MAX)


def push_sample(
    *,
    cpu_percent: float,
    ram_percent: float,
    ram_used_mb: float,
    db_size_mb: float,
    db_connections: int,
    rmq_mem_percent: float,
    rmq_messages: int,
    rmq_publish_rate: float,
) -> list[dict[str, Any]]:
    """Append a sample and return the current history list."""
    point = {
        "ts": datetime.now(UTC).isoformat(),
        "cpu_percent": round(cpu_percent, 2),
        "ram_percent": round(ram_percent, 2),
        "ram_used_mb": round(ram_used_mb, 1),
        "db_size_mb": round(db_size_mb, 2),
        "db_connections": db_connections,
        "rmq_mem_percent": round(rmq_mem_percent, 2),
        "rmq_messages": rmq_messages,
        "rmq_publish_rate": round(rmq_publish_rate, 3),
    }
    with _lock:
        _history.append(point)
        return list(_history)


def get_history() -> list[dict[str, Any]]:
    """Return a copy of the metric history."""
    with _lock:
        return list(_history)
