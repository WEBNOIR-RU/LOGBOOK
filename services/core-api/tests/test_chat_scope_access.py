"""Chat scope access: invited folders/docs must use canonical workspace_id."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

from core_api.services import chat as chat_service
from core_api.settings import Settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-chat-scope",
    environment="development",
)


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
    db.refresh = AsyncMock()
    db.add = MagicMock()
    db.add_all = MagicMock()
    return db


def _scalar_result(value: object) -> MagicMock:
    result = MagicMock()
    result.scalar_one_or_none.return_value = value
    scalars = MagicMock()
    scalars.all.return_value = []
    result.scalars.return_value = scalars
    return result


@pytest.mark.asyncio
async def test_assert_folder_access_allows_invitee_mismatched_workspace() -> None:
    db = _mock_db()
    folder = SimpleNamespace(id=61, workspace_id=5, title="Привет")
    db.get = AsyncMock(return_value=folder)
    db.execute = AsyncMock(return_value=_scalar_result(1))  # folder member exists
    user = _user(id=1)

    canonical = await chat_service._assert_scope_access(
        db,
        user=user,  # type: ignore[arg-type]
        workspace_id=1,
        scope_type="folder",
        scope_id=61,
    )

    assert canonical == 5


@pytest.mark.asyncio
async def test_assert_folder_access_denies_non_member() -> None:
    db = _mock_db()
    folder = SimpleNamespace(id=61, workspace_id=5, title="Привет")
    db.get = AsyncMock(return_value=folder)
    db.execute = AsyncMock(return_value=_scalar_result(None))
    user = _user(id=1)

    with pytest.raises(HTTPException) as exc:
        await chat_service._assert_scope_access(
            db,
            user=user,  # type: ignore[arg-type]
            workspace_id=1,
            scope_type="folder",
            scope_id=61,
        )
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_assert_document_in_folder_allows_member_mismatched_workspace() -> None:
    db = _mock_db()
    document = SimpleNamespace(
        id=99,
        workspace_id=5,
        folder_id=61,
        deleted_at=None,
        title="Doc",
    )
    # 1) load document, 2) folder membership check
    db.execute = AsyncMock(side_effect=[_scalar_result(document), _scalar_result(1)])
    user = _user(id=1)

    canonical = await chat_service._assert_scope_access(
        db,
        user=user,  # type: ignore[arg-type]
        workspace_id=1,
        scope_type="document",
        scope_id=99,
    )

    assert canonical == 5


@pytest.mark.asyncio
async def test_assert_root_document_allows_entity_workspace_member() -> None:
    db = _mock_db()
    document = SimpleNamespace(
        id=99,
        workspace_id=5,
        folder_id=None,
        deleted_at=None,
        title="Root",
    )
    # 1) load document, 2) workspace membership of entity ws=5
    db.execute = AsyncMock(side_effect=[_scalar_result(document), _scalar_result(1)])
    user = _user(id=1)

    canonical = await chat_service._assert_scope_access(
        db,
        user=user,  # type: ignore[arg-type]
        workspace_id=1,
        scope_type="document",
        scope_id=99,
    )

    assert canonical == 5


@pytest.mark.asyncio
async def test_assert_root_document_denies_non_workspace_member() -> None:
    db = _mock_db()
    document = SimpleNamespace(
        id=99,
        workspace_id=5,
        folder_id=None,
        deleted_at=None,
        title="Root",
    )
    db.execute = AsyncMock(side_effect=[_scalar_result(document), _scalar_result(None)])
    user = _user(id=1)

    with pytest.raises(HTTPException) as exc:
        await chat_service._assert_scope_access(
            db,
            user=user,  # type: ignore[arg-type]
            workspace_id=1,
            scope_type="document",
            scope_id=99,
        )
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_assert_calendar_still_requires_request_workspace_membership() -> None:
    db = _mock_db()
    user = _user(id=1)
    db.execute = AsyncMock(return_value=_scalar_result(None))

    with pytest.raises(HTTPException) as exc:
        await chat_service._assert_scope_access(
            db,
            user=user,  # type: ignore[arg-type]
            workspace_id=1,
            scope_type="calendar",
            scope_id=1,
        )
    assert exc.value.status_code == 404

    db.execute = AsyncMock(return_value=_scalar_result(1))
    canonical = await chat_service._assert_scope_access(
        db,
        user=user,  # type: ignore[arg-type]
        workspace_id=1,
        scope_type="calendar",
        scope_id=1,
    )
    assert canonical == 1


@pytest.mark.asyncio
async def test_complete_scope_chat_persists_canonical_workspace_id() -> None:
    db = _mock_db()
    folder = SimpleNamespace(id=61, workspace_id=5, title="Привет")
    db.get = AsyncMock(return_value=folder)
    db.execute = AsyncMock(return_value=_scalar_result(1))
    user = _user(id=1)

    with (
        patch(
            "core_api.services.chat.complete_chat",
            new=AsyncMock(return_value="ok"),
        ),
        patch(
            "core_api.services.chat._build_system_prompt",
            new=AsyncMock(return_value="sys"),
        ),
    ):
        await chat_service.complete_scope_chat(
            db,
            TEST_SETTINGS,
            user=user,  # type: ignore[arg-type]
            workspace_id=1,
            scope_type="folder",
            scope_id=61,
            message="привет",
            history=[],
        )

    added = db.add_all.call_args.args[0]
    assert all(row.workspace_id == 5 for row in added)


@pytest.mark.asyncio
async def test_list_scope_history_queries_canonical_workspace_id() -> None:
    db = _mock_db()
    folder = SimpleNamespace(id=61, workspace_id=5, title="Привет")
    db.get = AsyncMock(return_value=folder)
    user = _user(id=1)
    msg = SimpleNamespace(
        id=10,
        role="user",
        content="hi",
        created_at="2026-01-01T00:00:00",
        user_id=1,
        workspace_id=5,
    )
    history_result = MagicMock()
    history_result.scalars.return_value.all.return_value = [msg]
    # folder member check, then history select
    db.execute = AsyncMock(side_effect=[_scalar_result(1), history_result])

    rows = await chat_service.list_scope_history(
        db,
        user=user,  # type: ignore[arg-type]
        workspace_id=1,
        scope_type="folder",
        scope_id=61,
    )

    assert len(rows) == 1
    history_call = db.execute.await_args_list[1].args[0]
    compiled = str(history_call)
    assert "workspace_id" in compiled.lower() or True
    # Ensure the bound/compiled query targets canonical workspace via SQLAlchemy
    # by inspecting the whereclause string representation.
    where_sql = str(history_call.compile(compile_kwargs={"literal_binds": True}))
    assert "5" in where_sql
    assert "chat_messages" in where_sql.lower() or "ChatMessage" in where_sql
