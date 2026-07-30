"""Workspace announcements CRUD + broadcast send for platform admins."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from logbook_common.rate_limit import RateLimitExceeded, enforce_rate_limit
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.audit import write_audit
from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import User, WorkspaceAnnouncement
from admin_api.schemas import (
    AnnouncementItem,
    AnnouncementListResponse,
    AnnouncementPatchRequest,
    AnnouncementSendRequest,
    AnnouncementUpsertRequest,
)
from admin_api.settings import Settings, get_settings

router = APIRouter(prefix="/announcements", tags=["announcements"])

_SEVERITIES = frozenset({"info", "warning", "critical"})
_BUSY_STATUSES = frozenset({"queued", "sending", "sent"})


def _stats_dict(raw: Any) -> dict[str, Any]:
    if isinstance(raw, dict):
        return dict(raw)
    return {}


def _to_item(row: WorkspaceAnnouncement) -> AnnouncementItem:
    return AnnouncementItem(
        id=row.id,
        title=row.title,
        body=row.body,
        severity=row.severity,  # type: ignore[arg-type]
        is_active=row.is_active,
        deliver_banner=bool(getattr(row, "deliver_banner", True)),
        deliver_inbox=bool(getattr(row, "deliver_inbox", False)),
        deliver_email=bool(getattr(row, "deliver_email", False)),
        deliver_telegram=bool(getattr(row, "deliver_telegram", False)),
        broadcast_status=str(getattr(row, "broadcast_status", "draft") or "draft"),
        broadcast_started_at=getattr(row, "broadcast_started_at", None),
        broadcast_finished_at=getattr(row, "broadcast_finished_at", None),
        broadcast_stats=_stats_dict(getattr(row, "broadcast_stats", None)),
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _normalize_severity(raw: str) -> Literal["info", "warning", "critical"]:
    value = raw.strip().lower()
    if value not in _SEVERITIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="severity: info | warning | critical",
        )
    return value  # type: ignore[return-value]


@router.get("", response_model=AnnouncementListResponse)
async def list_announcements(
    _: Annotated[User, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AnnouncementListResponse:
    """List all workspace announcements (newest first)."""
    result = await db.execute(
        select(WorkspaceAnnouncement).order_by(WorkspaceAnnouncement.created_at.desc())
    )
    return AnnouncementListResponse(
        items=[_to_item(row) for row in result.scalars().all()]
    )


@router.post("", response_model=AnnouncementItem, status_code=status.HTTP_201_CREATED)
async def create_announcement(
    body: AnnouncementUpsertRequest,
    request: Request,
    admin: Annotated[User, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AnnouncementItem:
    """Create a global workspace announcement."""
    now = datetime.now(UTC)
    row = WorkspaceAnnouncement(
        title=body.title.strip(),
        body=body.body.strip(),
        severity=_normalize_severity(body.severity),
        is_active=body.is_active,
        deliver_banner=body.deliver_banner,
        deliver_inbox=body.deliver_inbox,
        deliver_email=body.deliver_email,
        deliver_telegram=body.deliver_telegram,
        broadcast_status="draft",
        broadcast_stats={},
        created_by_admin_id=admin.id,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    await db.flush()
    await write_audit(
        db,
        user_id=admin.id,
        action="announcements.create",
        params=json.dumps({"id": row.id, "title": row.title}, ensure_ascii=False),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    await db.refresh(row)
    return _to_item(row)


@router.patch("/{announcement_id}", response_model=AnnouncementItem)
async def patch_announcement(
    announcement_id: int,
    body: AnnouncementPatchRequest,
    request: Request,
    admin: Annotated[User, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AnnouncementItem:
    """Update announcement fields."""
    row = await db.get(WorkspaceAnnouncement, announcement_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    data = body.model_dump(exclude_unset=True)
    if "title" in data and data["title"] is not None:
        row.title = str(data["title"]).strip()
    if "body" in data and data["body"] is not None:
        row.body = str(data["body"]).strip()
    if "severity" in data and data["severity"] is not None:
        row.severity = _normalize_severity(str(data["severity"]))
    if "is_active" in data and data["is_active"] is not None:
        row.is_active = bool(data["is_active"])
    for flag in (
        "deliver_banner",
        "deliver_inbox",
        "deliver_email",
        "deliver_telegram",
    ):
        if flag in data and data[flag] is not None:
            setattr(row, flag, bool(data[flag]))
    row.updated_at = datetime.now(UTC)

    await write_audit(
        db,
        user_id=admin.id,
        action="announcements.patch",
        params=json.dumps(
            {"id": row.id, "fields": data},
            ensure_ascii=False,
            default=str,
        ),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    await db.refresh(row)
    return _to_item(row)


@router.post("/{announcement_id}/send", response_model=AnnouncementItem)
async def send_announcement(
    announcement_id: int,
    body: AnnouncementSendRequest,
    request: Request,
    admin: Annotated[User, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AnnouncementItem:
    """Queue multi-channel broadcast (processed by core-api worker)."""
    try:
        await enforce_rate_limit(
            key=f"admin-announce-send:{admin.id}",
            limit=settings.announcement_send_rate_limit,
            window_seconds=settings.announcement_send_rate_window_seconds,
            redis=None,
            detail="Слишком много рассылок. Подождите час.",
        )
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.detail,
        ) from exc

    row = await db.get(WorkspaceAnnouncement, announcement_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    if not (
        row.deliver_banner
        or row.deliver_inbox
        or row.deliver_email
        or row.deliver_telegram
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Выберите хотя бы один канал доставки",
        )

    if row.broadcast_status in _BUSY_STATUSES and not body.force:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Рассылка уже в статусе «{row.broadcast_status}». "
                "Передайте force=true для повторной отправки."
            ),
        )

    if body.force:
        row.broadcast_stats = {}
        row.broadcast_started_at = None
        row.broadcast_finished_at = None

    row.broadcast_status = "queued"
    row.is_active = True
    row.updated_at = datetime.now(UTC)

    await write_audit(
        db,
        user_id=admin.id,
        action="announcements.send",
        params=json.dumps(
            {
                "id": row.id,
                "force": body.force,
                "channels": {
                    "banner": row.deliver_banner,
                    "inbox": row.deliver_inbox,
                    "email": row.deliver_email,
                    "telegram": row.deliver_telegram,
                },
            },
            ensure_ascii=False,
        ),
        ip_address=request.client.host if request.client else None,
    )
    await db.commit()
    await db.refresh(row)
    return _to_item(row)


@router.delete("/{announcement_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_announcement(
    announcement_id: int,
    request: Request,
    admin: Annotated[User, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Delete an announcement (and cascade dismissals/deliveries)."""
    row = await db.get(WorkspaceAnnouncement, announcement_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    await write_audit(
        db,
        user_id=admin.id,
        action="announcements.delete",
        params=json.dumps(
            {"id": announcement_id, "title": row.title}, ensure_ascii=False
        ),
        ip_address=request.client.host if request.client else None,
    )
    await db.delete(row)
    await db.commit()
