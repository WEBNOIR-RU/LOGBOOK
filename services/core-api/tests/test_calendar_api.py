"""Tests for calendar event CRUD API."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from datetime import UTC, datetime, timedelta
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
    jwt_secret="test-secret-for-calendar-api",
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

    def scalars(self) -> _FakeResult:
        return self

    def unique(self) -> _FakeResult:
        return self

    def all(self) -> list[Any]:
        return list(self._many)


def _user(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 1,
        "login": "LB_A7K2M9X4",
        "email": "user@example.com",
        "name": "Тест",
        "surname": "Юзер",
        "status": "active",
        "avatar_url": "",
        "is_active": True,
        "plan_id": 1,
        "marketing_opt_in": False,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _workspace(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 10,
        "title": "Main",
        "slug": "main",
        "company_id": 1,
        "owner_id": 1,
        "created_at": datetime.now(UTC),
        "updated_at": datetime.now(UTC),
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _event(**overrides: Any) -> SimpleNamespace:
    now = datetime.now(UTC)
    base = {
        "id": 100,
        "workspace_id": 10,
        "creator_id": 1,
        "scope": "personal",
        "title": "Sync",
        "description": None,
        "starts_at": now.replace(hour=10, minute=0, second=0, microsecond=0),
        "ends_at": now.replace(hour=11, minute=0, second=0, microsecond=0),
        "status": "Запланировано",
        "created_at": now,
        "updated_at": now,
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
    db.delete = AsyncMock()
    db.add = MagicMock()
    return db


@pytest.mark.asyncio
async def test_list_calendar_events_filters_scope(client: AsyncClient) -> None:
    user = _user()
    workspace = _workspace()
    events = [_event(id=1, scope="personal"), _event(id=2, scope="personal")]

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(
        execute_results=[
            _FakeResult(one=workspace),
            _FakeResult(many=events),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get(
        "/api/v1/workspaces/10/calendar-events",
        params={"scope": "personal"},
    )
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 2
    assert body[0]["scope"] == "personal"
    assert body[0]["title"] == "Sync"


@pytest.mark.asyncio
async def test_list_calendar_events_not_member(client: AsyncClient) -> None:
    user = _user()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(execute_results=[_FakeResult(one=None)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/workspaces/99/calendar-events")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_create_calendar_event(client: AsyncClient) -> None:
    user = _user()
    workspace = _workspace()
    starts = datetime(2026, 7, 20, 10, 0, tzinfo=UTC)
    ends = starts + timedelta(hours=1)

    async def _current() -> SimpleNamespace:
        return user

    async def _refresh(obj: Any) -> None:
        obj.id = 42
        obj.created_at = datetime.now(UTC)
        obj.updated_at = obj.created_at

    db = _mock_db(execute_results=[_FakeResult(one=workspace)])
    db.refresh = AsyncMock(side_effect=_refresh)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/workspaces/10/calendar-events",
        json={
            "scope": "company",
            "title": "Demo",
            "starts_at": starts.isoformat(),
            "ends_at": ends.isoformat(),
            "status": "Активно",
        },
    )
    assert response.status_code == 201
    assert db.add.call_count == 1
    assert db.commit.await_count == 1
    body = response.json()
    assert body["id"] == 42
    assert body["scope"] == "company"
    assert body["title"] == "Demo"
    assert body["creator_id"] == 1


@pytest.mark.asyncio
async def test_create_rejects_inverted_range(client: AsyncClient) -> None:
    user = _user()
    workspace = _workspace()
    starts = datetime(2026, 7, 20, 12, 0, tzinfo=UTC)
    ends = starts - timedelta(hours=1)

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(execute_results=[_FakeResult(one=workspace)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/workspaces/10/calendar-events",
        json={
            "scope": "personal",
            "title": "Bad",
            "starts_at": starts.isoformat(),
            "ends_at": ends.isoformat(),
        },
    )
    assert response.status_code == 422
    assert db.add.call_count == 0


@pytest.mark.asyncio
async def test_update_calendar_event(client: AsyncClient) -> None:
    user = _user()
    event = _event()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(
        execute_results=[
            _FakeResult(one=event),
            _FakeResult(one=_workspace()),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/calendar-events/100",
        json={"title": "Updated", "status": "Завершено"},
    )
    assert response.status_code == 200
    assert event.title == "Updated"
    assert event.status == "Завершено"
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_delete_calendar_event(client: AsyncClient) -> None:
    user = _user()
    event = _event()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(
        execute_results=[
            _FakeResult(one=event),
            _FakeResult(one=_workspace()),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/calendar-events/100")
    assert response.status_code == 204
    assert db.delete.await_count == 1
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_delete_unknown_event(client: AsyncClient) -> None:
    user = _user()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(execute_results=[_FakeResult(one=None)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/calendar-events/404")
    assert response.status_code == 404
