"""Tests for team company creation and member management."""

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
from core_api.folder_access import ROLE_OWNER
from core_api.main import app
from core_api.services import company_service
from core_api.services.company_service import (
    can_create_team_company,
    slugify_company_name,
)
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-companies",
    environment="development",
)


class _FakeResult:
    def __init__(
        self,
        *,
        one: Any = None,
        many: list[Any] | None = None,
        first_row: Any = None,
    ) -> None:
        self._one = one
        self._many = many or []
        self._first_row = first_row

    def scalar_one_or_none(self) -> Any:
        return self._one

    def scalar_one(self) -> Any:
        return self._one

    def first(self) -> Any:
        return self._first_row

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
        "surname": "Компании",
        "status": "active",
        "avatar_url": "",
        "is_active": True,
        "plan_id": 3,
        "marketing_opt_in": False,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _company(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 20,
        "name": "Neural Archive",
        "owner_id": 1,
        "description": "Team workspace",
        "logo_url": None,
        "plan_id": 3,
        "kind": "team",
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _membership(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 100,
        "company_id": 20,
        "user_id": 1,
        "role_id": ROLE_OWNER,
        "joined_at": datetime.now(UTC).replace(tzinfo=None),
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _workspace(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 30,
        "title": "Neural Archive",
        "slug": "neural-archive",
        "company_id": 20,
        "owner_id": 1,
        "created_at": datetime.now(UTC),
        "updated_at": datetime.now(UTC),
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
async def test_can_create_team_company_falls_back_to_plan_ids(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Missing allow_team_company limit uses legacy PROFI plan ids."""
    monkeypatch.setattr(company_service, "TEAM_COMPANY_CREATION_ENABLED", True)
    db = MagicMock()
    db.execute = AsyncMock(return_value=_FakeResult(one=None))

    assert await can_create_team_company(db, _user(plan_id=1)) is False
    assert await can_create_team_company(db, _user(plan_id=2)) is False
    assert await can_create_team_company(db, _user(plan_id=3)) is True
    assert await can_create_team_company(db, _user(plan_id=4)) is True
    assert await can_create_team_company(db, _user(plan_id=5)) is True


@pytest.mark.asyncio
async def test_can_create_team_company_globally_disabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(company_service, "TEAM_COMPANY_CREATION_ENABLED", False)
    db = MagicMock()
    db.execute = AsyncMock(return_value=_FakeResult(one=None))
    assert await can_create_team_company(db, _user(plan_id=3)) is False
    assert await can_create_team_company(db, _user(plan_id=5)) is False


def test_slugify_company_name() -> None:
    assert slugify_company_name("Neural Archive Ltd.") == "neural-archive-ltd"
    assert slugify_company_name("   ") == "main"
    assert slugify_company_name("ООО Ромашка") == "main"


@pytest.mark.asyncio
async def test_get_my_team_company_none(client: AsyncClient) -> None:
    me = _user()

    async def _current() -> SimpleNamespace:
        return me

    db = _mock_db(
        execute_results=[
            _FakeResult(first_row=None),
        ],
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/companies/me")
    assert response.status_code == 200
    assert response.json() is None


@pytest.mark.asyncio
async def test_get_my_team_company_found(client: AsyncClient) -> None:
    me = _user()
    company = _company()
    membership = _membership()
    workspace = _workspace()

    async def _current() -> SimpleNamespace:
        return me

    db = _mock_db(
        execute_results=[
            _FakeResult(first_row=(membership, company)),
            _FakeResult(one=workspace),
            _FakeResult(one=2),
        ],
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/companies/me")
    assert response.status_code == 200
    body = response.json()
    assert body["id"] == 20
    assert body["name"] == "Neural Archive"
    assert body["workspace_id"] == 30
    assert body["member_count"] == 2
    assert body["my_role"] == "owner"
    assert body["can_manage"] is True


@pytest.mark.asyncio
async def test_create_company_temporarily_disabled(client: AsyncClient) -> None:
    me = _user(plan_id=3)

    async def _current() -> SimpleNamespace:
        return me

    db = _mock_db(execute_results=[])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/companies",
        json={"name": "New Team"},
    )
    assert response.status_code == 503
    assert "временно" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_create_company_forbidden_for_free_plan(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(company_service, "TEAM_COMPANY_CREATION_ENABLED", True)
    me = _user(plan_id=1)

    async def _current() -> SimpleNamespace:
        return me

    db = _mock_db(execute_results=[_FakeResult(one=None)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/companies",
        json={"name": "New Team"},
    )
    assert response.status_code == 403
    assert "PROFI" in response.json()["detail"]


@pytest.mark.asyncio
async def test_create_company_conflict_when_already_member(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(company_service, "TEAM_COMPANY_CREATION_ENABLED", True)
    me = _user(plan_id=3)

    async def _current() -> SimpleNamespace:
        return me

    db = _mock_db(
        execute_results=[
            _FakeResult(one=None),  # allow_team_company missing → PROFI fallback
            _FakeResult(one=100),  # already a member
        ],
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/companies",
        json={"name": "Second Team"},
    )
    assert response.status_code == 409


@pytest.mark.asyncio
async def test_list_company_members(client: AsyncClient) -> None:
    me = _user()
    company = _company()
    membership = _membership()

    async def _current() -> SimpleNamespace:
        return me

    db = _mock_db(
        execute_results=[
            _FakeResult(first_row=(membership, company)),
            _FakeResult(many=[membership]),
            _FakeResult(many=[me]),
        ],
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/companies/20/members")
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["role"] == "owner"
