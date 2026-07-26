"""Unit tests for plan limit metering and enforcement helpers."""

from __future__ import annotations

from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from core_api.services.plan_limits import (
    LIMIT_AUDIO_HOURS,
    LIMIT_DOCS_PER_FOLDER,
    LIMIT_MEETING_DURATION_MINUTES,
    assert_can_create_document,
    month_window_utc,
)


def test_month_window_utc_july() -> None:
    start, end = month_window_utc(datetime(2026, 7, 24, 15, 0, 0))
    assert start == datetime(2026, 7, 1, 0, 0, 0)
    assert end == datetime(2026, 8, 1, 0, 0, 0)


def test_month_window_utc_december() -> None:
    start, end = month_window_utc(datetime(2026, 12, 31, 23, 59, 59))
    assert start == datetime(2026, 12, 1, 0, 0, 0)
    assert end == datetime(2027, 1, 1, 0, 0, 0)


class _FakeResult:
    def __init__(self, *, one: object = None, many: list[object] | None = None) -> None:
        self._one = one
        self._many = many or []

    def scalar_one_or_none(self) -> object:
        return self._one

    def scalar_one(self) -> object:
        return self._one

    def all(self) -> list[object]:
        return list(self._many)


@pytest.mark.asyncio
async def test_assert_can_create_blocks_folder_doc_limit() -> None:
    user = SimpleNamespace(id=1, plan_id=1)
    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            # load_plan_limits
            _FakeResult(
                many=[
                    (LIMIT_DOCS_PER_FOLDER, 3),
                    (LIMIT_AUDIO_HOURS, 2),
                ]
            ),
            # count_documents_in_folder
            _FakeResult(one=3),
        ]
    )

    with pytest.raises(HTTPException) as exc:
        await assert_can_create_document(
            db,
            user=user,  # type: ignore[arg-type]
            workspace_id=10,
            folder_id=5,
            new_duration_seconds=60,
        )
    assert exc.value.status_code == 402
    assert "лимит файлов" in str(exc.value.detail).lower()


@pytest.mark.asyncio
async def test_assert_can_create_blocks_audio_hours() -> None:
    user = SimpleNamespace(id=1, plan_id=1)
    db = MagicMock()
    # 2h limit; already used 7000s (~1.94h); new file 600s → over
    db.execute = AsyncMock(
        side_effect=[
            _FakeResult(
                many=[
                    (LIMIT_DOCS_PER_FOLDER, 1_000_000),
                    (LIMIT_AUDIO_HOURS, 2),
                ]
            ),
            # used_audio_seconds_this_month rows
            _FakeResult(many=[(7000, None)]),
        ]
    )

    with pytest.raises(HTTPException) as exc:
        await assert_can_create_document(
            db,
            user=user,  # type: ignore[arg-type]
            workspace_id=10,
            folder_id=None,
            new_duration_seconds=600,
        )
    assert exc.value.status_code == 402
    assert "лимит аудио" in str(exc.value.detail).lower()


@pytest.mark.asyncio
async def test_assert_can_create_blocks_meeting_duration() -> None:
    user = SimpleNamespace(id=1, plan_id=1)
    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            _FakeResult(
                many=[
                    (LIMIT_DOCS_PER_FOLDER, 1_000_000),
                    (LIMIT_AUDIO_HOURS, 100_000),
                    (LIMIT_MEETING_DURATION_MINUTES, 45),
                ]
            ),
        ]
    )

    with pytest.raises(HTTPException) as exc:
        await assert_can_create_document(
            db,
            user=user,  # type: ignore[arg-type]
            workspace_id=10,
            folder_id=None,
            new_duration_seconds=46 * 60,
        )
    assert exc.value.status_code == 402
    assert "длительность" in str(exc.value.detail).lower()


@pytest.mark.asyncio
async def test_assert_can_create_allows_within_limits() -> None:
    user = SimpleNamespace(id=1, plan_id=1)
    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            _FakeResult(
                many=[
                    (LIMIT_DOCS_PER_FOLDER, 3),
                    (LIMIT_AUDIO_HOURS, 2),
                ]
            ),
            _FakeResult(one=1),  # folder docs
            _FakeResult(many=[(100, None)]),  # used audio
        ]
    )

    await assert_can_create_document(
        db,
        user=user,  # type: ignore[arg-type]
        workspace_id=10,
        folder_id=5,
        new_duration_seconds=60,
    )
