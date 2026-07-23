"""Saved SQL queries CRUD."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.models import AdminSavedQuery, User
from admin_api.schemas import SavedQueryCreate, SavedQueryItem, SavedQueryUpdate

router = APIRouter(prefix="/saved-queries", tags=["saved-queries"])


def _to_item(q: AdminSavedQuery) -> SavedQueryItem:
    return SavedQueryItem(
        id=q.id,
        title=q.title,
        sql_text=q.sql_text,
        created_at=q.created_at,
        updated_at=q.updated_at,
    )


@router.get("", response_model=list[SavedQueryItem])
async def list_queries(
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> list[SavedQueryItem]:
    """List saved queries for the current admin."""
    result = await db.execute(
        select(AdminSavedQuery)
        .where(AdminSavedQuery.user_id == admin.id)
        .order_by(AdminSavedQuery.updated_at.desc()),
    )
    return [_to_item(q) for q in result.scalars().all()]


@router.post("", response_model=SavedQueryItem, status_code=status.HTTP_201_CREATED)
async def create_query(
    body: SavedQueryCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> SavedQueryItem:
    """Save a new SQL query."""
    now = datetime.now(UTC)
    row = AdminSavedQuery(
        user_id=admin.id,
        title=body.title.strip(),
        sql_text=body.sql_text,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _to_item(row)


@router.patch("/{query_id}", response_model=SavedQueryItem)
async def update_query(
    query_id: int,
    body: SavedQueryUpdate,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> SavedQueryItem:
    """Update a saved query owned by the current admin."""
    row = await db.get(AdminSavedQuery, query_id)
    if row is None or row.user_id != admin.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Запрос не найден"
        )
    if body.title is not None:
        row.title = body.title.strip()
    if body.sql_text is not None:
        row.sql_text = body.sql_text
    row.updated_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(row)
    return _to_item(row)


@router.delete("/{query_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_query(
    query_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    admin: Annotated[User, Depends(get_current_admin)],
) -> None:
    """Delete a saved query."""
    row = await db.get(AdminSavedQuery, query_id)
    if row is None or row.user_id != admin.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Запрос не найден"
        )
    await db.delete(row)
    await db.commit()
