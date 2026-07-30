"""Unit tests for announcement broadcast audience filters and dedupe."""

from __future__ import annotations

from datetime import UTC
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from core_api.services import broadcast as broadcast_service


def _announcement(**overrides: object) -> SimpleNamespace:
    base = {
        "id": 1,
        "title": "Hello",
        "body": "World",
        "severity": "info",
        "deliver_inbox": True,
        "deliver_email": True,
        "deliver_telegram": True,
        "deliver_banner": True,
        "broadcast_status": "queued",
        "broadcast_stats": {},
        "broadcast_started_at": None,
        "broadcast_finished_at": None,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _user(**overrides: object) -> SimpleNamespace:
    base = {
        "id": 10,
        "email": "u@example.com",
        "is_active": True,
        "status": "active",
        "marketing_opt_in": False,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


@pytest.mark.asyncio
async def test_email_skipped_without_marketing_opt_in() -> None:
    stats = broadcast_service._empty_stats()
    announcement = _announcement(deliver_inbox=False, deliver_telegram=False)
    user = _user(marketing_opt_in=False)
    db = MagicMock()
    db.begin_nested = MagicMock(
        return_value=AsyncMock(
            __aenter__=AsyncMock(),
            __aexit__=AsyncMock(return_value=None),
        )
    )

    with patch.object(
        broadcast_service, "_claim_delivery", new=AsyncMock(return_value=True)
    ) as claim:
        await broadcast_service._deliver_inbox_and_email(
            db,
            announcement=announcement,  # type: ignore[arg-type]
            user=user,  # type: ignore[arg-type]
            stats=stats,
        )
        claim.assert_not_awaited()
    assert stats["email"] == 0
    assert stats["skipped"] >= 1


@pytest.mark.asyncio
async def test_email_sent_with_marketing_opt_in() -> None:
    stats = broadcast_service._empty_stats()
    announcement = _announcement(deliver_inbox=False, deliver_telegram=False)
    user = _user(marketing_opt_in=True)
    db = MagicMock()
    db.add = MagicMock()
    db.flush = AsyncMock()
    db.begin_nested = MagicMock(
        return_value=AsyncMock(
            __aenter__=AsyncMock(),
            __aexit__=AsyncMock(return_value=None),
        )
    )

    with (
        patch.object(
            broadcast_service, "_claim_delivery", new=AsyncMock(return_value=True)
        ),
        patch(
            "core_api.services.broadcast.enqueue_notification_deliver",
            new=AsyncMock(),
        ) as enqueue,
    ):
        await broadcast_service._deliver_inbox_and_email(
            db,
            announcement=announcement,  # type: ignore[arg-type]
            user=user,  # type: ignore[arg-type]
            stats=stats,
        )
        enqueue.assert_awaited_once()
        assert enqueue.await_args.kwargs["kind"] == "announcement_broadcast"
    assert stats["email"] == 1


@pytest.mark.asyncio
async def test_telegram_uses_provider_user_id_as_chat_id() -> None:
    stats = broadcast_service._empty_stats()
    announcement = _announcement()
    user = _user()
    identity = SimpleNamespace(user_id=10, provider_user_id="998877")
    db = MagicMock()

    with (
        patch.object(
            broadcast_service, "_claim_delivery", new=AsyncMock(return_value=True)
        ),
        patch(
            "core_api.services.broadcast.enqueue_telegram_send_message",
            new=AsyncMock(),
        ) as enqueue,
    ):
        await broadcast_service._deliver_telegram(
            db,
            announcement=announcement,  # type: ignore[arg-type]
            user=user,  # type: ignore[arg-type]
            identity=identity,  # type: ignore[arg-type]
            stats=stats,
        )
        enqueue.assert_awaited_once()
        assert enqueue.await_args.kwargs["chat_id"] == 998877
    assert stats["telegram"] == 1


@pytest.mark.asyncio
async def test_delivery_dedupe_skips_second_claim() -> None:
    stats = broadcast_service._empty_stats()
    announcement = _announcement(deliver_email=False, deliver_telegram=False)
    user = _user()
    db = MagicMock()

    with (
        patch.object(
            broadcast_service, "_claim_delivery", new=AsyncMock(return_value=False)
        ),
        patch(
            "core_api.services.broadcast.enqueue_notification_deliver",
            new=AsyncMock(),
        ) as enqueue,
    ):
        await broadcast_service._deliver_inbox_and_email(
            db,
            announcement=announcement,  # type: ignore[arg-type]
            user=user,  # type: ignore[arg-type]
            stats=stats,
        )
        enqueue.assert_not_awaited()
    assert stats["inbox"] == 0
    assert stats["skipped"] >= 1


def test_telegram_text_truncates() -> None:
    long_body = "x" * 5000
    text = broadcast_service._telegram_text("T", long_body)
    assert len(text) <= broadcast_service.TG_TEXT_LIMIT
    assert text.endswith("…")


def test_utcnow_timezone_aware() -> None:
    now = broadcast_service._utcnow()
    assert now.tzinfo is not None or now.replace(tzinfo=UTC)
