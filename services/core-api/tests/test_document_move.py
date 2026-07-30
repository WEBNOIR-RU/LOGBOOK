"""Tests for PATCH /documents/{id} (move between folders / root)."""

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
    jwt_secret="test-secret-for-document-move",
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
        "report_type_id": None,
        "creator_id": 1,
        "transcription": None,
        "report": None,
        "assets": [],
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _folder(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 5,
        "workspace_id": 10,
        "owner_id": 1,
        "title": "Sprint",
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
async def test_move_document_to_folder(client: AsyncClient) -> None:
    owner = _user()
    document = _document(folder_id=None)
    target = _folder(id=5, workspace_id=10)

    async def _current() -> SimpleNamespace:
        return owner

    # load doc → ws member → (move) ws member → folder member → pins
    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(many=[]),
        ]
    )
    db.get = AsyncMock(return_value=target)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/documents/77",
        json={"folder_id": 5},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["id"] == 77
    assert body["folder_id"] == 5
    assert document.folder_id == 5
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_move_document_to_root(client: AsyncClient) -> None:
    owner = _user()
    document = _document(folder_id=5)

    async def _current() -> SimpleNamespace:
        return owner

    # load doc → ws member → folder member (source) → (move) ws member → pins
    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(many=[]),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/documents/77",
        json={"folder_id": None},
    )
    assert response.status_code == 200
    assert response.json()["folder_id"] is None
    assert document.folder_id is None
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_move_document_idempotent_same_folder(client: AsyncClient) -> None:
    owner = _user()
    document = _document(folder_id=5)

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(many=[]),
        ]
    )
    db.get = AsyncMock(return_value=_folder(id=5))

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/documents/77",
        json={"folder_id": 5},
    )
    assert response.status_code == 200
    assert response.json()["folder_id"] == 5
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_move_document_target_folder_wrong_workspace(
    client: AsyncClient,
) -> None:
    owner = _user()
    document = _document(folder_id=None)
    foreign = _folder(id=9, workspace_id=99)

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
        ]
    )
    db.get = AsyncMock(return_value=foreign)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/documents/77",
        json={"folder_id": 9},
    )
    assert response.status_code == 404
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_move_document_not_target_folder_member(client: AsyncClient) -> None:
    owner = _user()
    document = _document(folder_id=None)

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(one=None),  # not folder member
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/documents/77",
        json={"folder_id": 5},
    )
    assert response.status_code == 404
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_move_document_folder_invitee_forbidden(client: AsyncClient) -> None:
    """Shared-folder invitee without workspace membership cannot move."""
    invitee = _user(id=2, login="LB_GUEST", email="guest@example.com")
    document = _document(folder_id=5)

    async def _current() -> SimpleNamespace:
        return invitee

    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=None),  # not workspace member
            _FakeResult(one=invitee.id),  # folder member → can load
            _FakeResult(one=None),  # move: still not ws member
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/documents/77",
        json={"folder_id": None},
    )
    assert response.status_code == 404
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_rename_document_title(client: AsyncClient) -> None:
    owner = _user()
    document = _document(folder_id=None, title="Старое имя")

    async def _current() -> SimpleNamespace:
        return owner

    # load doc → ws member → (write) ws member → pins
    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(many=[]),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/documents/77",
        json={"title": "  Новое имя  "},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Новое имя"
    assert document.title == "Новое имя"
    assert document.folder_id is None
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_rename_document_empty_body_rejected(client: AsyncClient) -> None:
    owner = _user()
    document = _document()

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=document)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch("/api/v1/documents/77", json={})
    assert response.status_code == 400
    db.commit.assert_not_awaited()
