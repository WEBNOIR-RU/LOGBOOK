"""Consume platform.events and persist ASR / LLM results into Postgres."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any

from aio_pika.abc import AbstractIncomingMessage
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.orm import selectinload

from core_api.models import Document, Report, ReportType, Transcription
from core_api.outbox import queue_command

logger = logging.getLogger("core-api.events")


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _payload_ok(payload: dict[str, Any], *, routing_key: str) -> bool:
    """Business success: routing is *.done and payload.ok is not false."""
    if routing_key.endswith(".failed"):
        return False
    return payload.get("ok") is not False


def _document_id_of(payload: dict[str, Any]) -> int | None:
    raw = payload.get("document_id")
    if raw is None:
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


async def _get_document(
    db: AsyncSession,
    document_id: int,
) -> Document | None:
    result = await db.execute(
        select(Document)
        .options(
            selectinload(Document.transcription),
            selectinload(Document.report),
        )
        .where(Document.id == document_id, Document.deleted_at.is_(None))
    )
    return result.scalar_one_or_none()


async def _ensure_transcription(
    db: AsyncSession,
    document: Document,
) -> Transcription:
    if document.transcription is not None:
        return document.transcription
    row = Transcription(
        document_id=document.id,
        status="pending",
        created_at=_utcnow(),
    )
    db.add(row)
    await db.flush()
    document.transcription = row
    return row


async def _ensure_report(
    db: AsyncSession,
    document: Document,
) -> Report:
    if document.report is not None:
        return document.report
    row = Report(
        document_id=document.id,
        report_type_id=document.report_type_id,
        status="pending",
        sections={},
        selected_sections=[],
        created_at=_utcnow(),
        updated_at=_utcnow(),
    )
    db.add(row)
    await db.flush()
    document.report = row
    return row


async def _enqueue_generate_report(
    db: AsyncSession,
    document: Document,
    transcript: str,
) -> None:
    """Queue LLM report generation after successful ASR."""
    report = await _ensure_report(db, document)
    if report.status in {"processing", "ready"}:
        logger.info(
            "skip_llm_enqueue document_id=%s report_status=%s",
            document.id,
            report.status,
        )
        return

    system_prompt = "You are an assistant that writes meeting reports in Markdown."
    template_options: dict[str, Any] = {}
    selected_sections: list[Any] = list(report.selected_sections or [])

    report_type_id = report.report_type_id or document.report_type_id
    if report_type_id is not None:
        rt = await db.get(ReportType, report_type_id)
        if rt is not None:
            system_prompt = rt.system_prompt
            template_options = dict(rt.template_options or {})
            report.report_type_id = rt.id

    report.status = "processing"
    report.error_message = None
    report.updated_at = _utcnow()
    document.status = "processing"
    document.updated_at = _utcnow()

    await queue_command(
        db,
        routing_key="llm.generate_report",
        action="generate_report",
        payload={
            "document_id": document.id,
            "transcript": transcript,
            "system_prompt": system_prompt,
            "selected_sections": selected_sections,
            "template_options": template_options,
        },
    )


async def handle_transcription_event(
    db: AsyncSession,
    *,
    routing_key: str,
    payload: dict[str, Any],
) -> None:
    """Persist ASR result and optionally enqueue LLM."""
    document_id = _document_id_of(payload)
    if document_id is None:
        logger.warning(
            "transcription_event_missing_document_id routing_key=%s",
            routing_key,
        )
        return

    document = await _get_document(db, document_id)
    if document is None:
        logger.warning(
            "transcription_event_unknown_document document_id=%s",
            document_id,
        )
        return

    transcription = await _ensure_transcription(db, document)
    success = _payload_ok(payload, routing_key=routing_key)

    if success:
        text = str(payload.get("text") or "")
        transcription.status = "succeeded"
        transcription.text = text
        transcription.language = (
            str(payload["language"]) if payload.get("language") else None
        )
        elapsed = payload.get("elapsed")
        transcription.asr_elapsed = float(elapsed) if elapsed is not None else None
        chunks = payload.get("chunks")
        transcription.asr_chunks = int(chunks) if chunks is not None else None
        duration = payload.get("duration_seconds")
        if duration is not None:
            try:
                duration_int = int(duration)
            except (TypeError, ValueError):
                duration_int = 0
            if duration_int > 0:
                transcription.duration_seconds = duration_int
        transcription.error_message = None
        transcription.completed_at = _utcnow()
        document.status = "processing"
        document.updated_at = _utcnow()
        await _enqueue_generate_report(db, document, text)
        logger.info(
            "transcription_persisted document_id=%s status=succeeded",
            document_id,
        )
        return

    error = str(payload.get("error") or "transcription failed")
    transcription.status = "failed"
    transcription.error_message = error[:4000]
    transcription.completed_at = _utcnow()
    document.status = "uploaded"
    document.updated_at = _utcnow()
    logger.info(
        "transcription_persisted document_id=%s status=failed error=%s",
        document_id,
        error[:200],
    )


async def handle_llm_event(
    db: AsyncSession,
    *,
    routing_key: str,
    payload: dict[str, Any],
) -> None:
    """Persist LLM report result."""
    document_id = _document_id_of(payload)
    if document_id is None:
        logger.warning(
            "llm_event_missing_document_id routing_key=%s",
            routing_key,
        )
        return

    document = await _get_document(db, document_id)
    if document is None:
        logger.warning("llm_event_unknown_document document_id=%s", document_id)
        return

    report = await _ensure_report(db, document)
    success = _payload_ok(payload, routing_key=routing_key)

    if success:
        sections = payload.get("sections")
        report.status = "ready"
        report.content_markdown = str(payload.get("content_markdown") or "")
        report.sections = sections if isinstance(sections, dict) else {}
        report.error_message = None
        report.updated_at = _utcnow()
        document.status = "ready"
        document.updated_at = _utcnow()
        logger.info("report_persisted document_id=%s status=ready", document_id)
        return

    error = str(payload.get("error") or "report generation failed")
    report.status = "failed"
    report.error_message = error[:4000]
    report.updated_at = _utcnow()
    document.status = "processing"
    document.updated_at = _utcnow()
    logger.info(
        "report_persisted document_id=%s status=failed error=%s",
        document_id,
        error[:200],
    )


def make_platform_events_handler(
    session_factory: async_sessionmaker[AsyncSession],
) -> Any:
    """Build aio-pika handler that persists worker completion events."""

    async def handle(
        data: dict[str, Any],
        message: AbstractIncomingMessage,
    ) -> None:
        routing_key = str(message.routing_key or "")
        payload = data.get("payload")
        if not isinstance(payload, dict):
            payload = {}

        action = str(data.get("action") or "")
        logger.info(
            "platform_event routing_key=%s action=%s correlation_id=%s",
            routing_key,
            action,
            data.get("correlation_id"),
        )

        # Ignore ping / echo noise
        if action == "ping" or routing_key.endswith(".ping.done"):
            return

        async with session_factory() as db:
            if "transcription.transcribe" in routing_key:
                await handle_transcription_event(
                    db,
                    routing_key=routing_key,
                    payload=payload,
                )
                await db.commit()
                return

            if "llm.generate_report" in routing_key:
                await handle_llm_event(
                    db,
                    routing_key=routing_key,
                    payload=payload,
                )
                await db.commit()
                return

            if routing_key.endswith(".done") or routing_key.endswith(".failed"):
                logger.debug(
                    "platform_event_ignored routing_key=%s",
                    routing_key,
                )

    return handle
