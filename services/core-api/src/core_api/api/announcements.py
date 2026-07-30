"""Public workspace announcements for the authenticated app."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.models import AnnouncementDismissal, User, WorkspaceAnnouncement

router = APIRouter(prefix="/announcements", tags=["announcements"])


class AnnouncementOut(BaseModel):
    """Active announcement payload for the workspace banner."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    body: str
    severity: str
    created_at: datetime


@router.get("/active", response_model=list[AnnouncementOut])
async def list_active_announcements(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[AnnouncementOut]:
    """Return active announcements the user has not dismissed."""
    dismissed = exists().where(
        AnnouncementDismissal.user_id == user.id,
        AnnouncementDismissal.announcement_id == WorkspaceAnnouncement.id,
    )
    result = await db.execute(
        select(WorkspaceAnnouncement)
        .where(
            WorkspaceAnnouncement.is_active.is_(True),
            WorkspaceAnnouncement.deliver_banner.is_(True),
            ~dismissed,
        )
        .order_by(WorkspaceAnnouncement.created_at.desc())
        .limit(5)
    )
    return [AnnouncementOut.model_validate(row) for row in result.scalars().all()]


@router.post("/{announcement_id}/dismiss", status_code=status.HTTP_204_NO_CONTENT)
async def dismiss_announcement(
    announcement_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Dismiss an announcement for the current user."""
    announcement = await db.get(WorkspaceAnnouncement, announcement_id)
    if announcement is None or not announcement.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")

    existing = await db.execute(
        select(AnnouncementDismissal.id).where(
            AnnouncementDismissal.user_id == user.id,
            AnnouncementDismissal.announcement_id == announcement_id,
        )
    )
    if existing.scalar_one_or_none() is None:
        db.add(
            AnnouncementDismissal(
                user_id=user.id,
                announcement_id=announcement_id,
                dismissed_at=datetime.now(UTC),
            )
        )
        await db.commit()
