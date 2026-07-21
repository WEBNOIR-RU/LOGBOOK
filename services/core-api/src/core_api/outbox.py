"""Transactional outbox: queue commands in Postgres, publish to RabbitMQ."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from logbook_common.messaging import publish_command
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from core_api.models.outbox import OutboxMessage

logger = logging.getLogger("core-api.outbox")

TopologyGetter = Callable[[], Any]
MAX_PUBLISH_ATTEMPTS = 10


async def queue_command(
    db: AsyncSession,
    *,
    routing_key: str,
    action: str,
    payload: dict[str, Any] | None = None,
    correlation_id: str | None = None,
) -> OutboxMessage:
    """Insert a pending outbox row in the current DB transaction.

    The caller must commit. A background publisher drains pending rows
    to RabbitMQ so domain writes and broker publishes stay consistent.
    """
    message = OutboxMessage(
        routing_key=routing_key,
        action=action,
        payload=payload or {},
        correlation_id=correlation_id or str(uuid4()),
        status="pending",
        attempts=0,
        last_error=None,
        created_at=datetime.now(UTC).replace(tzinfo=None),
        published_at=None,
    )
    db.add(message)
    await db.flush()
    logger.info(
        "outbox_queued id=%s routing_key=%s action=%s correlation_id=%s",
        message.id,
        routing_key,
        action,
        message.correlation_id,
    )
    return message


async def publish_pending_batch(
    session_factory: async_sessionmaker[AsyncSession],
    get_topology: TopologyGetter,
    *,
    batch_size: int = 50,
) -> int:
    """Publish up to ``batch_size`` pending outbox rows. Returns published count."""
    topology = get_topology()
    if topology is None:
        return 0

    published = 0
    async with session_factory() as session:
        result = await session.execute(
            select(OutboxMessage)
            .where(OutboxMessage.status == "pending")
            .order_by(OutboxMessage.id.asc())
            .limit(batch_size)
            .with_for_update(skip_locked=True)
        )
        rows = list(result.scalars().all())
        if not rows:
            return 0

        for row in rows:
            row.attempts += 1
            try:
                await publish_command(
                    topology,
                    routing_key=row.routing_key,
                    action=row.action,
                    payload=dict(row.payload),
                    source="core-api",
                    correlation_id=row.correlation_id,
                )
                row.status = "published"
                row.published_at = datetime.now(UTC).replace(tzinfo=None)
                row.last_error = None
                published += 1
            except Exception as exc:  # noqa: BLE001
                row.last_error = str(exc)[:2000]
                if row.attempts >= MAX_PUBLISH_ATTEMPTS:
                    row.status = "failed"
                    logger.error(
                        "outbox_publish_failed_permanent id=%s attempts=%s error=%s",
                        row.id,
                        row.attempts,
                        exc,
                    )
                else:
                    logger.warning(
                        "outbox_publish_failed id=%s attempts=%s error=%s",
                        row.id,
                        row.attempts,
                        exc,
                    )

        await session.commit()

    if published:
        logger.info("outbox_published count=%s", published)
    return published


async def run_outbox_publisher(
    session_factory: async_sessionmaker[AsyncSession],
    get_topology: TopologyGetter,
    stop: asyncio.Event,
    *,
    poll_seconds: float = 1.0,
) -> None:
    """Background loop: drain transactional outbox to RabbitMQ."""
    logger.info("outbox_publisher_started poll_seconds=%s", poll_seconds)
    while not stop.is_set():
        try:
            await publish_pending_batch(session_factory, get_topology)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("outbox_publisher_tick_failed")
        try:
            await asyncio.wait_for(stop.wait(), timeout=poll_seconds)
        except TimeoutError:
            continue
    logger.info("outbox_publisher_stopped")


async def start_outbox_publisher(
    *,
    session_factory: async_sessionmaker[AsyncSession],
    get_topology: TopologyGetter,
    poll_seconds: float = 1.0,
) -> tuple[asyncio.Event, asyncio.Task[None]]:
    """Start the outbox publisher task. Returns (stop_event, task)."""
    stop = asyncio.Event()
    task = asyncio.create_task(
        run_outbox_publisher(
            session_factory,
            get_topology,
            stop,
            poll_seconds=poll_seconds,
        ),
        name="outbox-publisher",
    )
    return stop, task
