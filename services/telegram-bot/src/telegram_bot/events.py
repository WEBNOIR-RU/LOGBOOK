"""RabbitMQ events consumer — replaces polling for document readiness."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from aio_pika.abc import AbstractIncomingMessage
from logbook_common.messaging import (
    TELEGRAM_BOT_EVENTS_QUEUE,
    BrokerTopology,
    start_events_consumer,
)

logger = logging.getLogger("telegram_bot.events")

OnDocumentDone = Callable[[int, dict[str, Any]], Awaitable[None]]


class DocumentTracker:
    """Track pending documents and notify when transcription + report are ready.

    Primary path: RabbitMQ ``telegram_bot.events`` consumer (dedicated queue,
    same bindings as ``platform.events`` — does not compete with core-api).
    Fallback: periodic polling every ``fallback_seconds``.
    """

    def __init__(
        self,
        topology: BrokerTopology,
        *,
        on_ready: OnDocumentDone,
        fallback_seconds: int = 300,
    ) -> None:
        self._topology = topology
        self._on_ready = on_ready
        self._fallback_seconds = fallback_seconds
        self._pending: dict[int, dict[str, Any]] = {}
        self._fallback_task: asyncio.Task[None] | None = None
        self._fallback_poll: Callable[[], Awaitable[None]] | None = None

    # -- pending tracking ---------------------------------------------------

    def add(self, doc_id: int, info: dict[str, Any]) -> None:
        """Register a document for tracking."""
        self._pending[doc_id] = info

    def remove(self, doc_id: int) -> None:
        """Stop tracking a document."""
        self._pending.pop(doc_id, None)

    def take(self, doc_id: int) -> dict[str, Any] | None:
        """Atomically claim a pending document for delivery.

        Returns ``None`` if the document was already claimed/removed — used to
        prevent duplicate Telegram messages when multiple ``*.done`` events
        arrive close together.
        """
        return self._pending.pop(doc_id, None)

    @property
    def pending_count(self) -> int:
        return len(self._pending)

    # -- event handler ------------------------------------------------------

    async def _handle_event(
        self,
        data: dict[str, Any],
        message: AbstractIncomingMessage,
    ) -> None:
        """Handle incoming ``*.done`` / ``*.failed`` events."""
        action = str(data.get("action", ""))
        payload = data.get("payload")
        if not isinstance(payload, dict):
            return

        raw_doc_id = payload.get("document_id")
        if raw_doc_id is None:
            return
        try:
            doc_id = int(raw_doc_id)
        except (TypeError, ValueError):
            return
        if doc_id not in self._pending:
            return

        if not (action.endswith(".done") or action.endswith(".failed")):
            return

        logger.info(
            "document_event action=%s document_id=%s routing_key=%s",
            action,
            doc_id,
            message.routing_key,
        )

        await self._on_ready(doc_id, self._pending[doc_id])

    # -- start / stop -------------------------------------------------------

    async def start(self, fallback_poll: Callable[[], Awaitable[None]]) -> None:
        """Start consuming platform events + fallback polling."""
        await start_events_consumer(
            self._topology,
            queue_name=TELEGRAM_BOT_EVENTS_QUEUE,
            handler=self._handle_event,
        )
        self._fallback_poll = fallback_poll
        self._fallback_task = asyncio.create_task(self._fallback_loop())
        logger.info(
            "document_tracker_started fallback_seconds=%s",
            self._fallback_seconds,
        )

    async def stop(self) -> None:
        """Cancel fallback task."""
        if self._fallback_task is not None:
            self._fallback_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._fallback_task
            self._fallback_task = None
        self._fallback_poll = None

    async def _fallback_loop(self) -> None:
        """Periodically poll for documents not yet resolved by events."""
        while True:
            await asyncio.sleep(self._fallback_seconds)
            if self._pending and self._fallback_poll is not None:
                logger.info(
                    "fallback_poll_start pending=%d",
                    len(self._pending),
                )
                try:
                    await self._fallback_poll()
                except Exception:
                    logger.exception("fallback_poll_error")
