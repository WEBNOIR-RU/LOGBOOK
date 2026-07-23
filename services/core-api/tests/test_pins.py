"""Tests for per-user folder/document pins."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.folder_access import ROLE_OWNER
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-pins",
    environment="development",
)


class _FakeResult:
    def __init__(self, *, one: object | None = None) -> None:
        self._one = one

    def scalar_one_or_none(self) -> object | None:
        return self._one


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


def _user() -> SimpleNamespace:
    return SimpleNamespace(
        id=1,
        login="LB_OWNER01",
        email="owner@example.com",
        name="Владелец",
        surname="Папки",
        status="active",
        avatar_url="",
        is_active=True,
        plan_id=1,
        marketing_opt_in=False,
    )


def _folder(owner: SimpleNamespace) -> SimpleNamespace:
    membership = SimpleNamespace(
        folder_id=5,
        user_id=owner.id,
        role_id=ROLE_OWNER,
        joined_at=None,
        user=owner,
    )
    return SimpleNamespace(
        id=5,
        workspace_id=10,
        owner_id=owner.id,
        owner=owner,
        title="Sprint",
        color_key="blue",
        sort_order=0,
        created_at=None,
        members=[membership],
    )


def _mock_db(*, execute_results: list[_FakeResult] | None = None) -> MagicMock:
    db = MagicMock()
    results = execute_results or []
    db.execute = AsyncMock(side_effect=results)
    db.commit = AsyncMock()
    db.add = MagicMock()
    return db


@pytest.mark.asyncio
async def test_set_folder_pin(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner)

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder), _FakeResult(one=None)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    with (
        patch(
            "core_api.api.folders.set_entity_pinned",
            new_callable=AsyncMock,
        ) as pin_mock,
        patch(
            "core_api.api.folders.publish_folder_pin_changed",
            new_callable=AsyncMock,
        ) as publish_mock,
    ):
        response = await client.put(
            "/api/v1/folders/5/pin",
            json={"pinned": True},
        )

    assert response.status_code == 204
    pin_mock.assert_awaited_once()
    db.commit.assert_awaited()
    publish_mock.assert_awaited_once_with(1, folder_id=5, pinned=True)
