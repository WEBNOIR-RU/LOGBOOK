"""Document create / process orchestration (domain + outbox)."""

from __future__ import annotations

import logging
from datetime import UTC, datetime

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core_api.broker import enqueue_transcribe
from core_api.media import build_storage_key, save_bytes
from core_api.media_duration import (
    estimate_duration_from_size,
    probe_audio_duration_seconds,
)
from core_api.models import (
    Document,
    DocumentAsset,
    Report,
    ReportType,
    Transcription,
    User,
)
from core_api.services.plan_limits import (
    assert_can_create_document,
    max_upload_bytes_for_user,
)
from core_api.settings import Settings

logger = logging.getLogger("core-api.documents")


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _format_upload_limit(max_bytes: int) -> str:
    mb = max_bytes / (1024 * 1024)
    if abs(mb - round(mb)) < 1e-9:
        return f"{int(round(mb))} МБ"
    return f"{mb:.1f} МБ"


async def create_document_with_audio(
    db: AsyncSession,
    *,
    settings: Settings,
    user: User,
    workspace_id: int,
    title: str,
    audio: UploadFile,
    folder_id: int | None = None,
    report_type_id: int | None = None,
    known_duration_seconds: int | None = None,
) -> Document:
    """Create document + asset + pending rows and queue ASR via outbox."""
    filename = (audio.filename or "audio.bin").strip() or "audio.bin"
    content_type = (audio.content_type or "application/octet-stream").strip()
    data = await audio.read()
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Empty audio file",
        )
    max_upload_bytes = await max_upload_bytes_for_user(db, user=user)
    if len(data) > max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=(
                f"Файл слишком большой для вашего тарифа "
                f"(макс. {_format_upload_limit(max_upload_bytes)})."
            ),
        )

    if report_type_id is not None:
        rt = await db.get(ReportType, report_type_id)
        if rt is None or not rt.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unknown report_type_id",
            )

    duration_seconds = known_duration_seconds
    if duration_seconds is None or duration_seconds <= 0:
        duration_seconds = probe_audio_duration_seconds(data, filename=filename)
    if duration_seconds is None or duration_seconds <= 0:
        duration_seconds = estimate_duration_from_size(len(data))

    await assert_can_create_document(
        db,
        user=user,
        workspace_id=workspace_id,
        folder_id=folder_id,
        new_duration_seconds=duration_seconds,
    )

    now = _utcnow()
    document = Document(
        creator_id=user.id,
        workspace_id=workspace_id,
        folder_id=folder_id,
        report_type_id=report_type_id,
        title=title.strip() or filename,
        raw_audio_url=None,
        status="uploaded",
        created_at=now,
        updated_at=now,
        deleted_at=None,
    )
    db.add(document)
    await db.flush()

    storage_key = build_storage_key(document_id=document.id, filename=filename)
    _, digest = await save_bytes(settings.media_root, storage_key, data)

    asset = DocumentAsset(
        document_id=document.id,
        storage_key=storage_key,
        original_filename=filename,
        content_type=content_type,
        size_bytes=len(data),
        sha256=digest,
        created_at=now,
    )
    db.add(asset)
    await db.flush()

    transcription = Transcription(
        document_id=document.id,
        asset_id=asset.id,
        status="processing",
        duration_seconds=duration_seconds,
        created_at=now,
    )
    report = Report(
        document_id=document.id,
        report_type_id=report_type_id,
        status="pending",
        sections={},
        selected_sections=[],
        created_at=now,
        updated_at=now,
    )
    db.add(transcription)
    db.add(report)

    document.status = "processing"
    document.updated_at = now
    document.raw_audio_url = storage_key

    await enqueue_transcribe(
        db,
        document_id=document.id,
        filename=filename,
        storage_key=storage_key,
    )
    await db.commit()

    result = await db.execute(
        select(Document)
        .options(
            selectinload(Document.transcription),
            selectinload(Document.report),
            selectinload(Document.assets),
        )
        .where(Document.id == document.id)
    )
    created = result.scalar_one()
    logger.info(
        "document_created id=%s workspace_id=%s storage_key=%s",
        created.id,
        workspace_id,
        storage_key,
    )
    return created


async def reprocess_document(
    db: AsyncSession,
    *,
    document: Document,
) -> Document:
    """Re-queue ASR for an existing document that has an asset."""
    result = await db.execute(
        select(Document)
        .options(
            selectinload(Document.transcription),
            selectinload(Document.report),
            selectinload(Document.assets),
        )
        .where(Document.id == document.id)
    )
    doc = result.scalar_one()
    if not doc.assets:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document has no audio asset",
        )

    asset = doc.assets[0]
    now = _utcnow()
    if doc.transcription is None:
        doc.transcription = Transcription(
            document_id=doc.id,
            asset_id=asset.id,
            status="processing",
            created_at=now,
        )
        db.add(doc.transcription)
    else:
        doc.transcription.status = "processing"
        doc.transcription.error_message = None
        doc.transcription.asset_id = asset.id

    if doc.report is None:
        doc.report = Report(
            document_id=doc.id,
            report_type_id=doc.report_type_id,
            status="pending",
            sections={},
            selected_sections=[],
            created_at=now,
            updated_at=now,
        )
        db.add(doc.report)
    else:
        doc.report.status = "pending"
        doc.report.error_message = None
        doc.report.content_markdown = None
        doc.report.updated_at = now

    doc.status = "processing"
    doc.updated_at = now

    await enqueue_transcribe(
        db,
        document_id=doc.id,
        filename=asset.original_filename,
        storage_key=asset.storage_key,
    )
    await db.commit()
    await db.refresh(doc)
    return doc
