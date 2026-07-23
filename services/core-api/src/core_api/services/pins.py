"""User pin helpers for folders and documents."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.models.user_prefs import UserPin

PinEntityType = str


async def load_pinned_ids(
    db: AsyncSession,
    *,
    user_id: int,
    entity_type: PinEntityType,
) -> set[int]:
    """Return pinned entity ids for the user."""
    result = await db.execute(
        select(UserPin.entity_id).where(
            UserPin.user_id == user_id,
            UserPin.entity_type == entity_type,
        )
    )
    return {int(row[0]) for row in result.all()}


async def set_entity_pinned(
    db: AsyncSession,
    *,
    user_id: int,
    entity_type: PinEntityType,
    entity_id: int,
    pinned: bool,
) -> None:
    """Pin or unpin an entity for the current user."""
    if pinned:
        existing = await db.execute(
            select(UserPin.id).where(
                UserPin.user_id == user_id,
                UserPin.entity_type == entity_type,
                UserPin.entity_id == entity_id,
            )
        )
        if existing.scalar_one_or_none() is None:
            db.add(
                UserPin(
                    user_id=user_id,
                    entity_type=entity_type,
                    entity_id=entity_id,
                    created_at=datetime.now(UTC),
                )
            )
        return

    await db.execute(
        delete(UserPin).where(
            UserPin.user_id == user_id,
            UserPin.entity_type == entity_type,
            UserPin.entity_id == entity_id,
        )
    )
