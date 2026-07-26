"""Plan limit lookup and usage metering (audio hours, folder documents)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.media_duration import estimate_duration_from_size
from core_api.models import (
    Document,
    DocumentAsset,
    Plan,
    PlanLimit,
    Transcription,
    User,
)

LIMIT_AUDIO_HOURS = "max_audio_hours_month"
LIMIT_DOCS_PER_FOLDER = "max_documents_per_folder"
LIMIT_CHAT_REQUESTS = "max_chat_requests_month"
LIMIT_FOLDER_CHAT = "max_folder_chat_requests_month"
LIMIT_MEETING_DURATION_MINUTES = "max_meeting_duration_minutes"
LIMIT_RETENTION_DAYS = "retention_days"
LIMIT_ALLOW_TEAM_COMPANY = "allow_team_company"

KNOWN_PLAN_LIMIT_KEYS: frozenset[str] = frozenset(
    {
        LIMIT_AUDIO_HOURS,
        LIMIT_DOCS_PER_FOLDER,
        LIMIT_CHAT_REQUESTS,
        LIMIT_FOLDER_CHAT,
        LIMIT_MEETING_DURATION_MINUTES,
        LIMIT_RETENTION_DAYS,
        LIMIT_ALLOW_TEAM_COMPANY,
    }
)

# Soft "unlimited" ceiling used in seed data for Profi+.
_EFFECTIVELY_UNLIMITED = 100_000


def is_effectively_unlimited(value: int) -> bool:
    """Return True when a numeric cap should be treated as unlimited."""
    return value <= 0 or value >= _EFFECTIVELY_UNLIMITED


@dataclass(frozen=True, slots=True)
class PlanUsageSnapshot:
    """Current-month usage vs plan caps for the authenticated user."""

    plan_id: int
    plan_slug: str
    plan_title: str
    used_audio_seconds: int
    limit_audio_seconds: int
    document_count: int
    limits: dict[str, int]


def month_window_utc(now: datetime | None = None) -> tuple[datetime, datetime]:
    """Return [start, end) of the current UTC calendar month."""
    current = now or datetime.now(UTC).replace(tzinfo=None)
    start = current.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    if start.month == 12:
        end = start.replace(year=start.year + 1, month=1)
    else:
        end = start.replace(month=start.month + 1)
    return start, end


async def get_plan_limit_value(
    db: AsyncSession,
    *,
    plan_id: int,
    limit_key: str,
    default: int,
) -> int:
    """Load a single numeric plan limit, falling back to ``default``."""
    result = await db.execute(
        select(PlanLimit.limit_value).where(
            PlanLimit.plan_id == plan_id,
            PlanLimit.limit_key == limit_key,
        )
    )
    value = result.scalar_one_or_none()
    if value is None:
        return default
    return int(value)


async def load_plan_limits(
    db: AsyncSession,
    *,
    plan_id: int,
) -> dict[str, int]:
    """Return all limit_key → limit_value pairs for a plan."""
    result = await db.execute(
        select(PlanLimit.limit_key, PlanLimit.limit_value).where(
            PlanLimit.plan_id == plan_id,
        )
    )
    return {str(key): int(value) for key, value in result.all()}


async def used_audio_seconds_this_month(
    db: AsyncSession,
    *,
    user_id: int,
    now: datetime | None = None,
) -> int:
    """Sum billed audio seconds for documents the user created this month.

    Soft-deleted documents still count — otherwise quota can be bypassed.
    """
    start, end = month_window_utc(now)
    result = await db.execute(
        select(Transcription.duration_seconds, DocumentAsset.size_bytes)
        .select_from(Document)
        .join(Transcription, Transcription.document_id == Document.id)
        .outerjoin(DocumentAsset, DocumentAsset.id == Transcription.asset_id)
        .where(
            Document.creator_id == user_id,
            Document.created_at >= start,
            Document.created_at < end,
        )
    )
    total = 0
    for duration, size_bytes in result.all():
        if duration is not None and int(duration) > 0:
            total += int(duration)
        elif size_bytes is not None:
            total += estimate_duration_from_size(int(size_bytes))
    return total


async def count_documents_in_folder(
    db: AsyncSession,
    *,
    workspace_id: int,
    folder_id: int | None,
) -> int:
    """Count non-deleted documents in a folder (or workspace root)."""
    conditions = [
        Document.workspace_id == workspace_id,
        Document.deleted_at.is_(None),
    ]
    if folder_id is None:
        conditions.append(Document.folder_id.is_(None))
    else:
        conditions.append(Document.folder_id == folder_id)

    result = await db.execute(
        select(func.count()).select_from(Document).where(*conditions)
    )
    return int(result.scalar_one() or 0)


async def count_user_documents(
    db: AsyncSession,
    *,
    user_id: int,
) -> int:
    """Count all non-deleted documents created by the user."""
    result = await db.execute(
        select(func.count())
        .select_from(Document)
        .where(Document.creator_id == user_id, Document.deleted_at.is_(None))
    )
    return int(result.scalar_one() or 0)


async def get_usage_snapshot(
    db: AsyncSession,
    *,
    user: User,
) -> PlanUsageSnapshot:
    """Build usage + limits for the storage widget / billing UI."""
    plan = await db.get(Plan, user.plan_id)
    limits = await load_plan_limits(db, plan_id=user.plan_id)
    used_seconds = await used_audio_seconds_this_month(db, user_id=user.id)
    doc_count = await count_user_documents(db, user_id=user.id)
    audio_hours = int(limits.get(LIMIT_AUDIO_HOURS, 2))
    return PlanUsageSnapshot(
        plan_id=user.plan_id,
        plan_slug=plan.slug if plan is not None else "free",
        plan_title=plan.title if plan is not None else "Free",
        used_audio_seconds=used_seconds,
        limit_audio_seconds=max(0, audio_hours) * 3600,
        document_count=doc_count,
        limits=limits,
    )


async def assert_can_create_document(
    db: AsyncSession,
    *,
    user: User,
    workspace_id: int,
    folder_id: int | None,
    new_duration_seconds: int,
) -> None:
    """Raise HTTP 402 when folder doc or monthly audio quota would be exceeded."""
    limits = await load_plan_limits(db, plan_id=user.plan_id)

    max_docs = int(limits.get(LIMIT_DOCS_PER_FOLDER, 3))
    if not is_effectively_unlimited(max_docs):
        current_docs = await count_documents_in_folder(
            db,
            workspace_id=workspace_id,
            folder_id=folder_id,
        )
        if current_docs >= max_docs:
            where = "в этой папке" if folder_id is not None else "в корне архива"
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=(
                    f"Достигнут лимит файлов {where} "
                    f"({current_docs}/{max_docs}). Обновите тариф."
                ),
            )

    max_meeting_minutes = int(limits.get(LIMIT_MEETING_DURATION_MINUTES, 0))
    if not is_effectively_unlimited(max_meeting_minutes) and new_duration_seconds > 0:
        max_seconds = max_meeting_minutes * 60
        if new_duration_seconds > max_seconds:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=(
                    f"Длительность файла превышает лимит тарифа "
                    f"({max_meeting_minutes} мин на встречу). Обновите тариф."
                ),
            )

    max_hours = int(limits.get(LIMIT_AUDIO_HOURS, 2))
    limit_seconds = max(0, max_hours) * 3600
    if limit_seconds > 0 and not is_effectively_unlimited(max_hours):
        used = await used_audio_seconds_this_month(db, user_id=user.id)
        if used + max(0, new_duration_seconds) > limit_seconds:
            used_h = used / 3600
            limit_h = limit_seconds / 3600
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=(
                    f"Достигнут лимит аудио на месяц "
                    f"({_format_hours(used_h)}/{_format_hours(limit_h)} ч). "
                    "Обновите тариф или дождитесь следующего месяца."
                ),
            )


def usage_snapshot_dict(snapshot: PlanUsageSnapshot) -> dict[str, Any]:
    """Serialize usage snapshot for API responses."""
    return {
        "plan_id": snapshot.plan_id,
        "plan_slug": snapshot.plan_slug,
        "plan_title": snapshot.plan_title,
        "used_audio_seconds": snapshot.used_audio_seconds,
        "limit_audio_seconds": snapshot.limit_audio_seconds,
        "document_count": snapshot.document_count,
        "limits": snapshot.limits,
    }


def _format_hours(hours: float) -> str:
    if abs(hours - round(hours)) < 1e-9:
        return str(int(round(hours)))
    return f"{hours:.1f}"
