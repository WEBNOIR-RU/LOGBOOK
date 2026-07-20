"""Calendar event CRUD routes."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.models import CalendarEvent, User, Workspace, WorkspaceMember
from core_api.schemas import (
    CalendarEventCreate,
    CalendarEventOut,
    CalendarEventScope,
    CalendarEventUpdate,
)

router = APIRouter(tags=["calendar"])


async def _require_workspace_member(
    db: AsyncSession,
    *,
    user_id: int,
    workspace_id: int,
) -> Workspace:
    """Load workspace if the user is a member; else 404."""
    result = await db.execute(
        select(Workspace)
        .join(
            WorkspaceMember,
            WorkspaceMember.workspace_id == Workspace.id,
        )
        .where(
            Workspace.id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    workspace = result.scalar_one_or_none()
    if workspace is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    return workspace


def _validate_range(starts_at: datetime, ends_at: datetime) -> None:
    """Reject inverted time ranges."""
    if ends_at < starts_at:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="ends_at must be >= starts_at",
        )


async def _get_event_for_member(
    db: AsyncSession,
    *,
    event_id: int,
    user_id: int,
) -> CalendarEvent:
    """Load event if the user belongs to its workspace; else 404."""
    result = await db.execute(select(CalendarEvent).where(CalendarEvent.id == event_id))
    event = result.scalar_one_or_none()
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    await _require_workspace_member(
        db,
        user_id=user_id,
        workspace_id=event.workspace_id,
    )
    return event


@router.get(
    "/workspaces/{workspace_id}/calendar-events",
    response_model=list[CalendarEventOut],
)
async def list_calendar_events(
    workspace_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    scope: Annotated[CalendarEventScope | None, Query()] = None,
    from_: Annotated[
        datetime | None,
        Query(alias="from"),
    ] = None,
    to: Annotated[datetime | None, Query()] = None,
) -> list[CalendarEvent]:
    """List calendar events in a workspace, optionally filtered by scope and range."""
    await _require_workspace_member(db, user_id=user.id, workspace_id=workspace_id)

    stmt = select(CalendarEvent).where(CalendarEvent.workspace_id == workspace_id)
    if scope is not None:
        stmt = stmt.where(CalendarEvent.scope == scope)
    if from_ is not None:
        stmt = stmt.where(CalendarEvent.ends_at >= from_)
    if to is not None:
        stmt = stmt.where(CalendarEvent.starts_at <= to)
    stmt = stmt.order_by(CalendarEvent.starts_at.asc(), CalendarEvent.id.asc())

    result = await db.execute(stmt)
    return list(result.scalars().all())


@router.post(
    "/workspaces/{workspace_id}/calendar-events",
    response_model=CalendarEventOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_calendar_event(
    workspace_id: int,
    payload: CalendarEventCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CalendarEvent:
    """Create a calendar event in a workspace."""
    await _require_workspace_member(db, user_id=user.id, workspace_id=workspace_id)
    _validate_range(payload.starts_at, payload.ends_at)

    now = datetime.now(UTC)
    event = CalendarEvent(
        workspace_id=workspace_id,
        creator_id=user.id,
        scope=payload.scope,
        title=payload.title.strip(),
        description=payload.description,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        status=payload.status.strip() or "Запланировано",
        created_at=now,
        updated_at=now,
    )
    db.add(event)
    await db.commit()
    await db.refresh(event)
    return event


@router.patch("/calendar-events/{event_id}", response_model=CalendarEventOut)
async def update_calendar_event(
    event_id: int,
    payload: CalendarEventUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CalendarEvent:
    """Update a calendar event."""
    event = await _get_event_for_member(db, event_id=event_id, user_id=user.id)

    data = payload.model_dump(exclude_unset=True)
    if "title" in data and data["title"] is not None:
        data["title"] = data["title"].strip()
    if "status" in data and data["status"] is not None:
        data["status"] = data["status"].strip()

    starts_at = data.get("starts_at", event.starts_at)
    ends_at = data.get("ends_at", event.ends_at)
    _validate_range(starts_at, ends_at)

    for key, value in data.items():
        setattr(event, key, value)
    event.updated_at = datetime.now(UTC)

    await db.commit()
    await db.refresh(event)
    return event


@router.delete("/calendar-events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_calendar_event(
    event_id: int,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Delete a calendar event."""
    event = await _get_event_for_member(db, event_id=event_id, user_id=user.id)
    await db.delete(event)
    await db.commit()
