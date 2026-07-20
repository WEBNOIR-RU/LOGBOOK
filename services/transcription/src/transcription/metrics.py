"""Prometheus metrics for transcription worker."""

from __future__ import annotations

from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest

REQUESTS_TOTAL = Counter(
    "transcribe_requests_total",
    "Количество запросов транскрибации",
    ["action", "provider", "status"],
)

DURATION_SECONDS = Histogram(
    "transcribe_duration_seconds",
    "Длительность этапов транскрибации в секундах",
    ["action", "provider", "stage"],
    buckets=(0.1, 0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600),
)

FILE_SIZE_BYTES = Histogram(
    "transcribe_file_size_bytes",
    "Размер аудио после decode в байтах",
    ["action"],
    buckets=(10_000, 100_000, 500_000, 1_000_000, 5_000_000, 10_000_000, 25_000_000),
)

CHUNKS_COUNT = Histogram(
    "transcribe_chunks_count",
    "Количество чанков на запрос",
    ["action"],
    buckets=(1, 2, 3, 5, 10, 20, 50),
)


def metrics_payload() -> tuple[bytes, str]:
    """Build Prometheus exposition payload."""
    return generate_latest(), CONTENT_TYPE_LATEST


def record_request(
    *,
    action: str,
    provider: str,
    status: str,
    file_size: int,
    chunks: int,
    split_sec: float,
    transcribe_sec: float,
    total_sec: float,
) -> None:
    """Record metrics for a transcription attempt."""
    REQUESTS_TOTAL.labels(action=action, provider=provider, status=status).inc()
    FILE_SIZE_BYTES.labels(action=action).observe(file_size)
    CHUNKS_COUNT.labels(action=action).observe(chunks)

    provider_label = provider or "none"
    DURATION_SECONDS.labels(
        action=action,
        provider=provider_label,
        stage="split",
    ).observe(split_sec)
    DURATION_SECONDS.labels(
        action=action,
        provider=provider_label,
        stage="transcribe",
    ).observe(transcribe_sec)
    DURATION_SECONDS.labels(
        action=action,
        provider=provider_label,
        stage="total",
    ).observe(total_sec)
