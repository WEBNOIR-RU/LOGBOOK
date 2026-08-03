"""Tests for PATCH /folders/{id} (title / subtitle / cover)."""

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
from core_api.folder_access import ROLE_MEMBER, ROLE_OWNER
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-folder-update",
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


def _member_user(**overrides: Any) -> SimpleNamespace:
    return _user(
        id=2,
        login="LB_MEMBER2",
        email="member@example.com",
        name="Участник",
        surname="Два",
        **overrides,
    )


def _folder_member(
    user: SimpleNamespace,
    *,
    role_id: int = ROLE_MEMBER,
    folder_id: int = 5,
) -> SimpleNamespace:
    return SimpleNamespace(
        folder_id=folder_id,
        user_id=user.id,
        role_id=role_id,
        joined_at=datetime.now(UTC),
        user=user,
    )


def _folder(
    owner: SimpleNamespace,
    members: list[SimpleNamespace],
    **overrides: Any,
) -> SimpleNamespace:
    base = {
        "id": 5,
        "workspace_id": 10,
        "owner_id": owner.id,
        "owner": owner,
        "title": "Sprint",
        "subtitle": "",
        "color_key": "blue",
        "sort_order": 0,
        "created_at": datetime.now(UTC),
        "members": members,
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
    db.delete = AsyncMock()
    db.get = AsyncMock(return_value=None)
    return db


@pytest.mark.asyncio
async def test_update_folder_title_subtitle_cover(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(
        execute_results=[
            _FakeResult(one=folder),
            _FakeResult(many=[]),  # pinned ids
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/folders/5",
        json={
            "title": "  Новая папка  ",
            "subtitle": "  Рабочая  ",
            "color_key": "03",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Новая папка"
    assert body["subtitle"] == "Рабочая"
    assert body["color_key"] == "03"
    assert folder.title == "Новая папка"
    assert folder.subtitle == "Рабочая"
    assert folder.color_key == "03"
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_update_folder_empty_body_rejected(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch("/api/v1/folders/5", json={})
    assert response.status_code == 400
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_update_folder_forbidden_for_non_owner(client: AsyncClient) -> None:
    owner = _user()
    member = _member_user()
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            _folder_member(member, role_id=ROLE_MEMBER),
        ],
    )

    async def _current() -> SimpleNamespace:
        return member

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/folders/5",
        json={"title": "Чужое"},
    )
    assert response.status_code == 403
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_update_folder_not_found(client: AsyncClient) -> None:
    owner = _user()

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=None)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/folders/5",
        json={"title": "Нет папки"},
    )
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_update_folder_clears_subtitle(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(
        owner,
        [_folder_member(owner, role_id=ROLE_OWNER)],
        subtitle="Рабочая",
    )

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(
        execute_results=[
            _FakeResult(one=folder),
            _FakeResult(many=[]),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/folders/5",
        json={"subtitle": ""},
    )
    assert response.status_code == 200
    assert response.json()["subtitle"] == ""
    assert folder.subtitle == ""
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_update_folder_rejects_empty_title(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/folders/5",
        json={"title": "   "},
    )
    assert response.status_code == 422
    db.commit.assert_not_awaited()
