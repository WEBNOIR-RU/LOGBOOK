"""Tests for billing alert helpers (owner skip, free-only quota mail)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from core_api.services import billing_alerts
from core_api.services.plan_limits import PlanUsageSnapshot


@pytest.mark.asyncio
async def test_quota_alert_skipped_for_paid_plan() -> None:
    user = SimpleNamespace(id=2, plan_id=2, email="paid@example.com")
    with patch.object(
        billing_alerts,
        "SessionLocal",
    ) as session_factory:
        session = AsyncMock()
        session.__aenter__ = AsyncMock(return_value=session)
        session.__aexit__ = AsyncMock(return_value=None)
        session.get = AsyncMock(return_value=SimpleNamespace(slug="start"))
        session_factory.return_value = session
        with patch.object(
            billing_alerts,
            "_persist_system_notification",
            new=AsyncMock(),
        ) as persist:
            await billing_alerts.maybe_notify_quota_limit_hit(
                user=user,  # type: ignore[arg-type]
                limit_key="audio",
                detail="limit",
            )
            persist.assert_not_awaited()


@pytest.mark.asyncio
async def test_plan_expiring_skipped_for_owner() -> None:
    user = SimpleNamespace(id=9, plan_id=5, email="owner@example.com")
    snap = PlanUsageSnapshot(
        plan_id=5,
        plan_slug="owner",
        plan_title="Владелец",
        used_audio_seconds=0,
        limit_audio_seconds=0,
        document_count=0,
        limits={},
        used_chat_requests=0,
        limit_chat_requests=0,
        period_start=datetime(2026, 7, 1),
        period_end=datetime(2026, 8, 1),
        plan_period_end_at=datetime.now(UTC) + timedelta(days=3),
        plan_expiring_soon=True,
    )
    with patch.object(
        billing_alerts,
        "_persist_system_notification",
        new=AsyncMock(),
    ) as persist:
        await billing_alerts.maybe_notify_plan_expiring(
            AsyncMock(),
            user=user,  # type: ignore[arg-type]
            snapshot=snap,
        )
        persist.assert_not_awaited()


@pytest.mark.asyncio
async def test_plan_expiring_fires_for_paid_near_end() -> None:
    user = SimpleNamespace(id=3, plan_id=2, email="paid@example.com")
    snap = PlanUsageSnapshot(
        plan_id=2,
        plan_slug="start",
        plan_title="Старт",
        used_audio_seconds=0,
        limit_audio_seconds=0,
        document_count=0,
        limits={},
        used_chat_requests=0,
        limit_chat_requests=0,
        period_start=datetime(2026, 7, 1),
        period_end=datetime(2026, 8, 1),
        plan_period_end_at=datetime.now(UTC) + timedelta(days=2),
        plan_expiring_soon=True,
    )
    with (
        patch.object(billing_alerts, "_redis_claim", new=AsyncMock(return_value=True)),
        patch.object(
            billing_alerts,
            "_persist_system_notification",
            new=AsyncMock(),
        ) as persist,
    ):
        await billing_alerts.maybe_notify_plan_expiring(
            AsyncMock(),
            user=user,  # type: ignore[arg-type]
            snapshot=snap,
        )
        persist.assert_awaited_once()
        assert persist.await_args.kwargs["kind_payload"] == "plan_expiring"
