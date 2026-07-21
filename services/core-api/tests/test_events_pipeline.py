"""Unit tests for platform events → Postgres persistence and outbox chaining."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from core_api.events import handle_llm_event, handle_transcription_event
from core_api.outbox import queue_command


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _document(**overrides: Any) -> SimpleNamespace:
    now = _utcnow()
    base: dict[str, Any] = {
        "id": 10,
        "status": "processing",
        "report_type_id": None,
        "updated_at": now,
        "transcription": SimpleNamespace(
            id=1,
            document_id=10,
            status="processing",
            text=None,
            language=None,
            asr_elapsed=None,
            asr_chunks=None,
            error_message=None,
            completed_at=None,
        ),
        "report": SimpleNamespace(
            id=2,
            document_id=10,
            report_type_id=None,
            status="pending",
            sections={},
            selected_sections=[],
            content_markdown=None,
            error_message=None,
            updated_at=now,
        ),
    }
    base.update(overrides)
    return SimpleNamespace(**base)


@pytest.mark.asyncio
async def test_transcription_success_queues_llm() -> None:
    doc = _document()
    db = AsyncMock()
    db.flush = AsyncMock()
    db.get = AsyncMock(return_value=None)

    with (
        patch("core_api.events._get_document", new=AsyncMock(return_value=doc)),
        patch("core_api.events.queue_command", new_callable=AsyncMock) as queued,
    ):
        await handle_transcription_event(
            db,
            routing_key="transcription.transcribe.done",
            payload={
                "ok": True,
                "document_id": 10,
                "text": "протокол встречи",
                "language": "ru",
                "elapsed": 1.5,
                "chunks": 2,
            },
        )

    assert doc.transcription.status == "succeeded"
    assert doc.transcription.text == "протокол встречи"
    assert doc.transcription.language == "ru"
    assert doc.report.status == "processing"
    queued.assert_awaited_once()
    call = queued.await_args
    assert call is not None
    kwargs = call.kwargs
    assert kwargs["routing_key"] == "llm.generate_report"
    assert kwargs["action"] == "generate_report"
    assert kwargs["payload"]["transcript"] == "протокол встречи"
    assert kwargs["payload"]["document_id"] == 10


@pytest.mark.asyncio
async def test_transcription_failure_marks_failed() -> None:
    doc = _document()
    db = AsyncMock()

    with (
        patch("core_api.events._get_document", new=AsyncMock(return_value=doc)),
        patch("core_api.events.queue_command", new_callable=AsyncMock) as queued,
    ):
        await handle_transcription_event(
            db,
            routing_key="transcription.transcribe.done",
            payload={"ok": False, "document_id": 10, "error": "boom"},
        )

    assert doc.transcription.status == "failed"
    assert doc.transcription.error_message == "boom"
    assert doc.status == "uploaded"
    queued.assert_not_awaited()


@pytest.mark.asyncio
async def test_llm_success_marks_document_ready() -> None:
    doc = _document()
    db = AsyncMock()

    with patch("core_api.events._get_document", new=AsyncMock(return_value=doc)):
        await handle_llm_event(
            db,
            routing_key="llm.generate_report.done",
            payload={
                "ok": True,
                "document_id": 10,
                "content_markdown": "# Report",
                "sections": {"a": 1},
            },
        )

    assert doc.report.status == "ready"
    assert doc.report.content_markdown == "# Report"
    assert doc.status == "ready"


@pytest.mark.asyncio
async def test_llm_failure_marks_report_failed() -> None:
    doc = _document()
    db = AsyncMock()

    with patch("core_api.events._get_document", new=AsyncMock(return_value=doc)):
        await handle_llm_event(
            db,
            routing_key="llm.generate_report.failed",
            payload={"document_id": 10, "error": "llm down"},
        )

    assert doc.report.status == "failed"
    assert doc.report.error_message == "llm down"


@pytest.mark.asyncio
async def test_queue_command_adds_outbox_row() -> None:
    db = MagicMock()
    db.add = MagicMock()
    db.flush = AsyncMock()

    message = await queue_command(
        db,
        routing_key="notifications.deliver",
        action="deliver",
        payload={"notification_id": 1},
        correlation_id="corr-1",
    )

    db.add.assert_called_once()
    assert message.routing_key == "notifications.deliver"
    assert message.action == "deliver"
    assert message.status == "pending"
    assert message.correlation_id == "corr-1"
    assert message.payload["notification_id"] == 1
