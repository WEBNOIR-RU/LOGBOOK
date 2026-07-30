"""Tests for clear chat history (per-user only)."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from core_api.services import chat as chat_service


def _user(**overrides: object) -> SimpleNamespace:
    base = {
        "id": 1,
        "login": "LB_USER01",
        "email": "user@example.com",
        "name": "User",
        "surname": "One",
        "status": "active",
        "avatar_url": "",
        "is_active": True,
        "plan_id": 1,
        "marketing_opt_in": False,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _mock_db() -> MagicMock:
    db = MagicMock()
    db.get = AsyncMock()
    db.execute = AsyncMock()
    db.commit = AsyncMock()
    return db


@pytest.mark.asyncio
async def test_clear_scope_history_deletes_only_current_user_rows() -> None:
    db = _mock_db()
    folder = SimpleNamespace(id=10, workspace_id=2, title="Shared")
    db.get = AsyncMock(return_value=folder)

    member_result = MagicMock()
    member_result.scalar_one_or_none.return_value = 1

    ids_result = MagicMock()
    ids_result.all.return_value = [(101,), (102,)]

    db.execute = AsyncMock(
        side_effect=[member_result, ids_result, MagicMock(), MagicMock()]
    )

    deleted = await chat_service.clear_scope_history(
        db,
        user=_user(id=7),  # type: ignore[arg-type]
        workspace_id=2,
        scope_type="folder",
        scope_id=10,
    )

    assert deleted == 2
    assert db.commit.await_count == 1
    # execute: membership check + select ids + delete reactions + delete messages
    assert db.execute.await_count == 4


@pytest.mark.asyncio
async def test_clear_scope_history_noop_when_empty() -> None:
    db = _mock_db()
    folder = SimpleNamespace(id=10, workspace_id=2, title="Shared")
    db.get = AsyncMock(return_value=folder)

    member_result = MagicMock()
    member_result.scalar_one_or_none.return_value = 1
    ids_result = MagicMock()
    ids_result.all.return_value = []
    db.execute = AsyncMock(side_effect=[member_result, ids_result])

    deleted = await chat_service.clear_scope_history(
        db,
        user=_user(id=7),  # type: ignore[arg-type]
        workspace_id=2,
        scope_type="folder",
        scope_id=10,
    )

    assert deleted == 0
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_list_scope_history_filters_by_user_id() -> None:
    db = _mock_db()
    folder = SimpleNamespace(id=10, workspace_id=2, title="Shared")
    db.get = AsyncMock(return_value=folder)

    member_result = MagicMock()
    member_result.scalar_one_or_none.return_value = 1

    msg = SimpleNamespace(
        id=5,
        role="user",
        content="hi",
        created_at="2026-01-01T00:00:00",
        user_id=7,
    )
    msgs_result = MagicMock()
    scalars = MagicMock()
    scalars.all.return_value = [msg]
    msgs_result.scalars.return_value = scalars

    db.execute = AsyncMock(side_effect=[member_result, msgs_result])

    with patch.object(
        chat_service, "_message_out", return_value={"id": 5, "role": "user"}
    ):
        rows = await chat_service.list_scope_history(
            db,
            user=_user(id=7),  # type: ignore[arg-type]
            workspace_id=2,
            scope_type="folder",
            scope_id=10,
        )

    assert len(rows) == 1
    history_call = db.execute.await_args_list[1]
    stmt = history_call.args[0]
    compiled = str(stmt.compile(compile_kwargs={"literal_binds": True}))
    assert "user_id" in compiled
    assert "7" in compiled


@pytest.mark.asyncio
async def test_clear_does_not_touch_other_users_messages() -> None:
    """Clear selects message ids only for the current user before delete."""
    db = _mock_db()
    folder = SimpleNamespace(id=10, workspace_id=2, title="Shared")
    db.get = AsyncMock(return_value=folder)

    member_result = MagicMock()
    member_result.scalar_one_or_none.return_value = 1
    ids_result = MagicMock()
    ids_result.all.return_value = [(55,)]
    db.execute = AsyncMock(
        side_effect=[member_result, ids_result, MagicMock(), MagicMock()]
    )

    deleted = await chat_service.clear_scope_history(
        db,
        user=_user(id=42),  # type: ignore[arg-type]
        workspace_id=2,
        scope_type="folder",
        scope_id=10,
    )
    assert deleted == 1
    select_ids_stmt = db.execute.await_args_list[1].args[0]
    compiled = str(select_ids_stmt.compile(compile_kwargs={"literal_binds": True}))
    assert "user_id" in compiled
    assert "42" in compiled
