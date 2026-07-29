"""Tests for DocumentTracker event handling."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from telegram_bot.events import DocumentTracker


@pytest.mark.asyncio
async def test_document_tracker_uses_dedicated_events_queue() -> None:
    """telegram-bot must not consume platform.events (competes with core-api)."""
    topology = MagicMock()
    on_ready = AsyncMock()
    tracker = DocumentTracker(topology, on_ready=on_ready, fallback_seconds=15)

    with patch(
        "telegram_bot.events.start_events_consumer",
        new_callable=AsyncMock,
    ) as start_consumer:
        await tracker.start(AsyncMock())
        start_consumer.assert_awaited_once()
        assert start_consumer.await_args.kwargs["queue_name"] == "telegram_bot.events"


@pytest.mark.asyncio
async def test_document_tracker_handles_done_event() -> None:
    topology = MagicMock()
    on_ready = AsyncMock()
    tracker = DocumentTracker(topology, on_ready=on_ready)
    tracker.add(42, {"chat_id": 100, "title": "Test"})

    message = MagicMock()
    message.routing_key = "transcription.transcribe.done"

    await tracker._handle_event(
        {
            "action": "transcription.transcribe.done",
            "payload": {"document_id": 42},
        },
        message,
    )

    on_ready.assert_awaited_once_with(42, {"chat_id": 100, "title": "Test"})


@pytest.mark.asyncio
async def test_document_tracker_accepts_string_document_id() -> None:
    topology = MagicMock()
    on_ready = AsyncMock()
    tracker = DocumentTracker(topology, on_ready=on_ready)
    tracker.add(7, {"chat_id": 1})

    message = MagicMock()
    message.routing_key = "llm.generate_report.done"

    await tracker._handle_event(
        {
            "action": "llm.generate_report.done",
            "payload": {"document_id": "7"},
        },
        message,
    )

    on_ready.assert_awaited_once_with(7, {"chat_id": 1})


@pytest.mark.asyncio
async def test_document_tracker_take_claims_once() -> None:
    topology = MagicMock()
    tracker = DocumentTracker(topology, on_ready=AsyncMock())
    tracker.add(5, {"chat_id": 10, "title": "A"})

    first = tracker.take(5)
    second = tracker.take(5)

    assert first == {"chat_id": 10, "title": "A"}
    assert second is None
    assert tracker.pending_count == 0


@pytest.mark.asyncio
async def test_document_tracker_handles_failed_event() -> None:
    topology = MagicMock()
    on_ready = AsyncMock()
    tracker = DocumentTracker(topology, on_ready=on_ready)
    tracker.add(99, {"chat_id": 2})

    message = MagicMock()
    message.routing_key = "transcription.transcribe.failed"

    await tracker._handle_event(
        {
            "action": "transcription.transcribe.failed",
            "payload": {"document_id": 99, "error": "asr failed"},
        },
        message,
    )

    on_ready.assert_awaited_once_with(99, {"chat_id": 2})
