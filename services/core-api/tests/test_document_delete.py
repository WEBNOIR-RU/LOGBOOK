"""Tests for DELETE /documents/{id} (soft-delete)."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-document-delete",
    environment="development",
)


class _FakeResult:
    def __init__(
        self,
        *,
        one: Any = None,
        many: list[Any] | None = None,
    ) -> None:
        self._one = one
        self._many = many or []

    def scalar_one_or_none(self) -> Any:
        return self._one

    def scalar_one(self) -> Any:
        return self._one

    def scalars(self) -> _FakeResult:
        return self

    def unique(self) -> _FakeResult:
        return self

    def all(self) -> list[Any]:
        return list(self._many)


def _user(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 1,
        "login": "LB_OWNER01",
        "email": "owner@example.com",
        "name": "Владелец",
        "surname": "Папки",
        "status": "active",
        "avatar_url": "",
        "is_active": True,
        "plan_id": 1,
        "marketing_opt_in": False,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _document(**overrides: Any) -> SimpleNamespace:
    now = datetime.now(UTC).replace(tzinfo=None)
    base = {
        "id": 77,
        "workspace_id": 10,
        "folder_id": None,
        "title": "Протокол",
        "status": "ready",
        "created_at": now,
        "updated_at": now,
        "deleted_at": None,
        "report_type_id": None,
        "creator_id": 1,
        "transcription": None,
        "report": None,
        "assets": [],
    }
    base.update(overrides)
    return SimpleNamespace(**base)


@pytest.fixture
def override_settings() -> Generator[None, None, None]:
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    yield
    app.dependency_overrides.pop(get_settings, None)


@pytest.fixture
async def client(override_settings: None) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


def _mock_db(*, execute_results: list[_FakeResult] | None = None) -> MagicMock:
    db = MagicMock()
    results = execute_results or []
    db.execute = AsyncMock(side_effect=results)
    db.commit = AsyncMock()
    db.refresh = AsyncMock()
    db.flush = AsyncMock()
    db.add = MagicMock()
    db.get = AsyncMock(return_value=None)
    return db


@pytest.mark.asyncio
async def test_delete_document_soft_deletes(client: AsyncClient) -> None:
    owner = _user()
    document = _document()

    async def _current() -> SimpleNamespace:
        return owner

    # load doc → folder check skipped (no folder) → ws member → delete ws member
    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/documents/77")
    assert response.status_code == 204
    assert document.deleted_at is not None
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_delete_document_non_member_not_found(client: AsyncClient) -> None:
    outsider = _user(id=99)
    document = _document()

    async def _current() -> SimpleNamespace:
        return outsider

    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=None),  # not workspace member
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/documents/77")
    assert response.status_code == 404
    assert document.deleted_at is None
    db.commit.assert_not_awaited()
