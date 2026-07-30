"""Tests for core-api announcements list/dismiss helpers."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from core_api.api import announcements as announcements_api


@pytest.mark.asyncio
async def test_dismiss_unknown_announcement_404() -> None:
    db = MagicMock()
    db.get = AsyncMock(return_value=None)
    with pytest.raises(HTTPException) as exc:
        await announcements_api.dismiss_announcement(
            99,
            SimpleNamespace(id=1),  # type: ignore[arg-type]
            db,
        )
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_dismiss_creates_row_when_missing() -> None:
    db = MagicMock()
    db.get = AsyncMock(
        return_value=SimpleNamespace(id=5, is_active=True),
    )
    existing = MagicMock()
    existing.scalar_one_or_none.return_value = None
    db.execute = AsyncMock(return_value=existing)
    db.add = MagicMock()
    db.commit = AsyncMock()

    await announcements_api.dismiss_announcement(
        5,
        SimpleNamespace(id=7),  # type: ignore[arg-type]
        db,
    )
    assert db.add.call_count == 1
    row = db.add.call_args.args[0]
    assert row.user_id == 7
    assert row.announcement_id == 5
    assert isinstance(row.dismissed_at, datetime)
    assert row.dismissed_at.tzinfo is not None or row.dismissed_at.replace(tzinfo=UTC)
    db.commit.assert_awaited_once()
