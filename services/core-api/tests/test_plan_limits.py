"""Unit tests for plan limit metering and enforcement helpers."""

from __future__ import annotations

from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

from core_api.services.plan_limits import (
    LIMIT_AUDIO_HOURS,
    LIMIT_CHAT_REQUESTS,
    LIMIT_DOCS_PER_FOLDER,
    LIMIT_MEETING_DURATION_MINUTES,
    PlanUsageSnapshot,
    assert_can_chat,
    assert_can_create_document,
    is_owner_plan,
    month_window_utc,
    usage_snapshot_dict,
)


def test_month_window_utc_july() -> None:
    start, end = month_window_utc(datetime(2026, 7, 24, 15, 0, 0))
    assert start == datetime(2026, 7, 1, 0, 0, 0)
    assert end == datetime(2026, 8, 1, 0, 0, 0)


def test_month_window_utc_december() -> None:
    start, end = month_window_utc(datetime(2026, 12, 31, 23, 59, 59))
    assert start == datetime(2026, 12, 1, 0, 0, 0)
    assert end == datetime(2027, 1, 1, 0, 0, 0)


def test_is_owner_plan() -> None:
    assert is_owner_plan(plan_id=5) is True
    assert is_owner_plan(plan_slug="owner") is True
    assert is_owner_plan(plan_id=1, plan_slug="free") is False


def test_usage_snapshot_dict_includes_period_and_chat() -> None:
    snap = PlanUsageSnapshot(
        plan_id=1,
        plan_slug="free",
        plan_title="Free",
        used_audio_seconds=10,
        limit_audio_seconds=10800,
        document_count=2,
        limits={},
        used_chat_requests=3,
        limit_chat_requests=30,
        period_start=datetime(2026, 7, 1),
        period_end=datetime(2026, 8, 1),
        plan_period_end_at=None,
        plan_expiring_soon=False,
    )
    data = usage_snapshot_dict(snap)
    assert data["used_chat_requests"] == 3
    assert data["limit_chat_requests"] == 30
    assert data["period_start"] == datetime(2026, 7, 1)
    assert data["period_end"] == datetime(2026, 8, 1)
    assert data["plan_period_end_at"] is None
    assert data["plan_expiring_soon"] is False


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
            _FakeResult(
                many=[
                    (LIMIT_DOCS_PER_FOLDER, 3),
                    (LIMIT_AUDIO_HOURS, 2),
                ]
            ),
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
    user = SimpleNamespace(id=1, plan_id=1, email="u@example.com")
    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            _FakeResult(
                many=[
                    (LIMIT_DOCS_PER_FOLDER, 1_000_000),
                    (LIMIT_AUDIO_HOURS, 2),
                ]
            ),
            _FakeResult(many=[(7000, None)]),
        ]
    )

    with (
        patch(
            "core_api.services.billing_alerts.maybe_notify_quota_limit_hit",
            new=AsyncMock(),
        ),
        pytest.raises(HTTPException) as exc,
    ):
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
            _FakeResult(one=1),
            _FakeResult(many=[(100, None)]),
        ]
    )

    await assert_can_create_document(
        db,
        user=user,  # type: ignore[arg-type]
        workspace_id=10,
        folder_id=5,
        new_duration_seconds=60,
    )


@pytest.mark.asyncio
async def test_assert_can_chat_blocks_monthly_cap() -> None:
    user = SimpleNamespace(id=1, plan_id=1, email="u@example.com")
    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            _FakeResult(many=[(LIMIT_CHAT_REQUESTS, 30)]),
            _FakeResult(one=30),
        ]
    )
    with (
        patch(
            "core_api.services.billing_alerts.maybe_notify_quota_limit_hit",
            new=AsyncMock(),
        ),
        pytest.raises(HTTPException) as exc,
    ):
        await assert_can_chat(db, user=user, scope_type="document")  # type: ignore[arg-type]
    assert exc.value.status_code == 402
    assert "чат" in str(exc.value.detail).lower()


@pytest.mark.asyncio
async def test_assert_can_chat_allows_under_cap() -> None:
    user = SimpleNamespace(id=1, plan_id=1, email="u@example.com")
    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            _FakeResult(many=[(LIMIT_CHAT_REQUESTS, 30)]),
            _FakeResult(one=5),
        ]
    )
    await assert_can_chat(db, user=user, scope_type="document")  # type: ignore[arg-type]


def test_upload_mb_to_bytes_scales_and_caps() -> None:
    from core_api.services.plan_limits import (
        ABSOLUTE_MAX_UPLOAD_BYTES,
        upload_mb_to_bytes,
    )

    assert upload_mb_to_bytes(50) == 50 * 1024 * 1024
    assert upload_mb_to_bytes(1024) == ABSOLUTE_MAX_UPLOAD_BYTES
    assert upload_mb_to_bytes(10_000) == ABSOLUTE_MAX_UPLOAD_BYTES
