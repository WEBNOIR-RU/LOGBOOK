"""Tests for Telegram account linking API."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.db import get_db
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-telegram-api",
    environment="development",
    telegram_bot_username="logbook_test_bot",
    telegram_bot_internal_secret="bot-secret",
    telegram_link_ttl_seconds=600,
)


class _FakeResult:
    def __init__(
        self,
        value: Any = None,
        *,
        scalars_list: list[Any] | None = None,
    ) -> None:
        self._value = value
        self._scalars_list = scalars_list

    def scalar_one_or_none(self) -> Any:
        return self._value

    def scalar_one(self) -> Any:
        return self._value

    def scalars(self) -> Any:
        return SimpleNamespace(all=lambda: list(self._scalars_list or []))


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


def _mock_db(*, execute_values: list[Any] | None = None) -> MagicMock:
    db = MagicMock()
    values = list(execute_values or [])
    db.execute = AsyncMock(
        side_effect=[
            v if isinstance(v, _FakeResult) else _FakeResult(v) for v in values
        ]
    )
    db.commit = AsyncMock()
    db.flush = AsyncMock()
    db.delete = AsyncMock()
    db.add = MagicMock()
    db.rollback = AsyncMock()
    return db


def _active_user(**kwargs: Any) -> SimpleNamespace:
    defaults = {
        "id": 7,
        "email": "user@example.com",
        "is_active": True,
        "status": "active",
        "password_hash": "hash",
    }
    defaults.update(kwargs)
    return SimpleNamespace(**defaults)


@pytest.mark.asyncio
async def test_start_telegram_link_requires_auth(client: AsyncClient) -> None:
    response = await client.post("/api/v1/me/telegram/link")
    assert response.status_code in {401, 403}


@pytest.mark.asyncio
async def test_start_telegram_link_creates_deep_link(client: AsyncClient) -> None:
    user = _active_user()
    db = _mock_db(
        execute_values=[
            None,
            _FakeResult(scalars_list=[]),
        ]
    )  # no identity, no old states

    async def _override_db() -> AsyncIterator[MagicMock]:
        yield db

    from core_api.auth.deps import get_current_user

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = lambda: user
    response = await client.post("/api/v1/me/telegram/link")

    assert response.status_code == 200
    body = response.json()
    assert body["bot_username"] == "logbook_test_bot"
    assert body["deep_link"].startswith("https://t.me/logbook_test_bot?start=")
    assert body["expires_in_seconds"] == 600
    db.add.assert_called()
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_confirm_requires_bot_secret(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/auth/telegram/confirm",
        json={
            "token": "abc12345",
            "telegram_user_id": "111",
            "telegram_username": "demo",
        },
    )
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_confirm_links_and_issues_tokens(client: AsyncClient) -> None:
    user = _active_user()
    state = SimpleNamespace(
        state="link-token",
        mode="telegram_link",
        user_id=user.id,
        expires_at=datetime.now(UTC) + timedelta(minutes=5),
    )
    db = _mock_db(
        execute_values=[
            state,  # load state
            user,  # load user
            None,  # taken identity
            None,  # own identity
        ]
    )

    async def _override_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _override_db

    with patch(
        "core_api.api.telegram_auth._issue_session_tokens",
        new=AsyncMock(
            return_value=SimpleNamespace(
                access_token="access",
                refresh_token="refresh",
                session_id=99,
            )
        ),
    ):
        response = await client.post(
            "/api/v1/auth/telegram/confirm",
            headers={"X-Telegram-Bot-Secret": "bot-secret"},
            json={
                "token": "link-token",
                "telegram_user_id": "4242",
                "telegram_username": "demo_user",
                "chat_id": 4242,
            },
        )

    assert response.status_code == 200
    body = response.json()
    assert body["access_token"] == "access"
    assert body["email"] == "user@example.com"
    assert body["handle"] == "@demo_user"
    db.add.assert_called()
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_session_not_linked(client: AsyncClient) -> None:
    db = _mock_db(execute_values=[None])

    async def _override_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _override_db
    response = await client.post(
        "/api/v1/auth/telegram/session",
        headers={"X-Telegram-Bot-Secret": "bot-secret"},
        json={"telegram_user_id": "999"},
    )
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_unlink_telegram(client: AsyncClient) -> None:
    user = _active_user()
    identity = SimpleNamespace(id=1, provider="telegram", user_id=user.id)
    db = _mock_db(execute_values=[identity])

    async def _override_db() -> AsyncIterator[MagicMock]:
        yield db

    from core_api.auth.deps import get_current_user

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = lambda: user

    response = await client.delete("/api/v1/me/identities/telegram")
    assert response.status_code == 204
    db.delete.assert_awaited()
    db.commit.assert_awaited()
