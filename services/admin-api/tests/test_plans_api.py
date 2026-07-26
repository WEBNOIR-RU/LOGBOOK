"""API tests for admin plan catalogue CRUD."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from admin_api.deps import get_current_admin
from admin_api.db import get_db
from admin_api.main import app
from admin_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    admin_jwt_secret="test-admin-secret-for-plans",
    environment="development",
)


class _FakeResult:
    def __init__(
        self,
        *,
        one: Any = None,
        many: list[Any] | None = None,
        scalar: Any = None,
    ) -> None:
        self._one = one
        self._many = many or []
        self._scalar = scalar if scalar is not None else one

    def scalar_one_or_none(self) -> Any:
        return self._one

    def scalar_one(self) -> Any:
        return self._scalar

    def scalars(self) -> _FakeResult:
        return self

    def all(self) -> list[Any]:
        return list(self._many)


def _admin() -> SimpleNamespace:
    return SimpleNamespace(
        id=99,
        email="admin@example.com",
        login="LB_ADMIN01",
        name="Admin",
        surname="User",
        is_platform_admin=True,
        is_active=True,
    )


def _plan(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 2,
        "title": "Старт",
        "slug": "start",
        "price_rub_month": 990,
        "is_active": True,
        "description": "Персональный",
        "sort_order": 20,
        "is_public": True,
        "badge": None,
        "features": ["Telegram"],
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
    db.delete = AsyncMock()
    db.add = MagicMock()
    db.get = AsyncMock(return_value=None)
    return db


@pytest.mark.asyncio
async def test_list_plans(client: AsyncClient) -> None:
    plan = _plan()
    limit = SimpleNamespace(
        limit_key="max_audio_hours_month",
        limit_value=25,
    )

    async def _current() -> SimpleNamespace:
        return _admin()

    db = _mock_db(
        execute_results=[
            _FakeResult(many=[plan]),
            _FakeResult(many=[limit]),
            _FakeResult(scalar=3),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_admin] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/admin/plans")
    assert response.status_code == 200
    body = response.json()
    assert len(body["items"]) == 1
    assert body["items"][0]["slug"] == "start"
    assert body["items"][0]["users_count"] == 3
    assert body["items"][0]["limits"][0]["limit_value"] == 25


@pytest.mark.asyncio
async def test_create_plan(client: AsyncClient) -> None:
    created = _plan(id=10, slug="lite", title="Lite")

    async def _current() -> SimpleNamespace:
        return _admin()

    db = _mock_db(
        execute_results=[
            _FakeResult(one=None),  # unique slug
            _FakeResult(one=None),  # upsert limit lookup
            _FakeResult(many=[]),  # load limits
            _FakeResult(scalar=0),  # users count
        ]
    )

    async def _flush() -> None:
        created.id = 10

    db.flush = AsyncMock(side_effect=_flush)
    db.add = MagicMock(
        side_effect=lambda obj: (
            setattr(obj, "id", 10) if getattr(obj, "slug", None) == "lite" else None
        )
    )

    # After commit, refresh + _to_item needs get
    db.get = AsyncMock(return_value=created)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_admin] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/admin/plans",
        json={
            "title": "Lite",
            "slug": "Lite",
            "price_rub_month": 690,
            "description": "Персональный",
            "sort_order": 15,
            "is_public": True,
            "features": ["Шаблоны"],
            "limits": {"max_audio_hours_month": 20},
        },
    )
    assert response.status_code == 201
    assert response.json()["slug"] == "lite"
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_delete_free_forbidden(client: AsyncClient) -> None:
    plan = _plan(id=1, slug="free", title="Free")

    async def _current() -> SimpleNamespace:
        return _admin()

    db = _mock_db()
    db.get = AsyncMock(return_value=plan)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_admin] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/admin/plans/1")
    assert response.status_code == 400
    assert "free" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_delete_with_users_conflict(client: AsyncClient) -> None:
    plan = _plan(id=2, slug="start")

    async def _current() -> SimpleNamespace:
        return _admin()

    db = _mock_db(execute_results=[_FakeResult(scalar=5)])
    db.get = AsyncMock(return_value=plan)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_admin] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/admin/plans/2")
    assert response.status_code == 409


@pytest.mark.asyncio
async def test_create_rejects_unknown_limit_key(client: AsyncClient) -> None:
    async def _current() -> SimpleNamespace:
        return _admin()

    db = _mock_db(execute_results=[_FakeResult(one=None)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_admin] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/admin/plans",
        json={
            "title": "X",
            "slug": "custom-x",
            "price_rub_month": 100,
            "limits": {"not_a_real_key": 1},
        },
    )
    assert response.status_code == 400
