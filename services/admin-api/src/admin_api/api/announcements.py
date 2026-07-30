"""Workspace announcements CRUD for platform admins."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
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
    AnnouncementUpsertRequest,
)

router = APIRouter(prefix="/announcements", tags=["announcements"])

_SEVERITIES = frozenset({"info", "warning", "critical"})


def _to_item(row: WorkspaceAnnouncement) -> AnnouncementItem:
    return AnnouncementItem(
        id=row.id,
        title=row.title,
        body=row.body,
        severity=row.severity,  # type: ignore[arg-type]
        is_active=row.is_active,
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


@router.delete("/{announcement_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_announcement(
    announcement_id: int,
    request: Request,
    admin: Annotated[User, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Delete an announcement (and cascade dismissals)."""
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
