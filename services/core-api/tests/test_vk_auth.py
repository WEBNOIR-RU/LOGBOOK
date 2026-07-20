"""Tests for VK ID PKCE helpers and OAuth API routes."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.vk_id import (
    code_challenge_s256,
    generate_code_verifier,
    generate_oauth_state,
)
from core_api.db import get_db
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-vk-api",
    environment="development",
    vk_client_id="12345",
    vk_client_secret="",
    vk_redirect_uri="http://localhost:8080/api/v1/auth/vk/callback",
    vk_frontend_complete_url="http://localhost:5173/auth/vk/complete",
    vk_scope="email vkid.personal_info",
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
    db.get = AsyncMock(return_value=None)
    return db


def test_pkce_challenge_is_deterministic() -> None:
    verifier = "a" * 64
    challenge = code_challenge_s256(verifier)
    assert challenge == code_challenge_s256(verifier)
    assert "=" not in challenge
    assert len(challenge) == 43


def test_generate_code_verifier_length() -> None:
    verifier = generate_code_verifier(64)
    assert len(verifier) == 64
    assert all(ch.isalnum() or ch in "-_" for ch in verifier)


def test_generate_oauth_state_min_length() -> None:
    state = generate_oauth_state()
    assert len(state) >= 32


@pytest.mark.asyncio
async def test_vk_start_returns_authorize_url(client: AsyncClient) -> None:
    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    response = await client.post("/api/v1/auth/vk/start", json={"mode": "login"})
    assert response.status_code == 200
    body = response.json()
    assert "authorize_url" in body
    assert "id.vk.ru/authorize" in body["authorize_url"]
    assert "code_challenge=" in body["authorize_url"]
    assert "client_id=12345" in body["authorize_url"]
    assert db.add.called
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_vk_start_link_requires_auth(client: AsyncClient) -> None:
    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    response = await client.post("/api/v1/auth/vk/start", json={"mode": "link"})
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_vk_start_not_configured(client: AsyncClient) -> None:
    empty = Settings(
        jwt_secret="x",
        vk_client_id="",
        vk_redirect_uri="http://localhost:8080/api/v1/auth/vk/callback",
    )
    app.dependency_overrides[get_settings] = lambda: empty
    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    response = await client.post("/api/v1/auth/vk/start", json={"mode": "login"})
    assert response.status_code == 503


@pytest.mark.asyncio
async def test_vk_callback_and_exchange(client: AsyncClient) -> None:
    now = datetime.now(UTC)
    oauth_state = SimpleNamespace(
        state="state-abc",
        code_verifier="v" * 64,
        mode="login",
        user_id=None,
        device_id=None,
        expires_at=now + timedelta(minutes=5),
    )
    user = SimpleNamespace(
        id=7,
        is_active=True,
        status="active",
        email="vk@example.com",
        password_hash=None,
    )
    ticket_row = SimpleNamespace(
        ticket="ticket-value-1234567890",
        user_id=7,
        expires_at=now + timedelta(minutes=2),
    )

    db = _mock_db(
        execute_values=[
            # resolve: no identity
            None,
            # resolve: no email user
            None,
            # allocate login uniqueness
            None,
            # after create: load user for ticket path uses row.user_id
            user,
        ]
    )
    db.get = AsyncMock(side_effect=[oauth_state, ticket_row])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    vk_info = SimpleNamespace(
        provider_user_id="999",
        email="vk@example.com",
        first_name="Иван",
        last_name="П",
        avatar=None,
    )

    with (
        patch(
            "core_api.api.vk_auth.exchange_authorization_code",
            new=AsyncMock(return_value={"access_token": "vk-access"}),
        ),
        patch(
            "core_api.api.vk_auth.fetch_user_info",
            new=AsyncMock(return_value=vk_info),
        ),
        patch(
            "core_api.api.vk_auth._allocate_unique_login",
            new=AsyncMock(return_value="LB_TEST0001"),
        ),
        patch(
            "core_api.api.vk_auth._issue_ticket",
            new=AsyncMock(return_value="ticket-value-1234567890"),
        ),
        patch(
            "core_api.api.vk_auth._resolve_user_for_login",
            new=AsyncMock(return_value=user),
        ),
    ):
        cb = await client.get(
            "/api/v1/auth/vk/callback",
            params={
                "code": "auth-code",
                "state": "state-abc",
                "device_id": "device-1",
            },
            follow_redirects=False,
        )

    assert cb.status_code == 302
    assert "ticket=ticket-value-1234567890" in cb.headers["location"]

    # Reset db for exchange
    db2 = _mock_db(execute_values=[user])
    db2.get = AsyncMock(return_value=ticket_row)

    async def _get_db2() -> AsyncIterator[MagicMock]:
        yield db2

    app.dependency_overrides[get_db] = _get_db2

    ex = await client.post(
        "/api/v1/auth/vk/exchange",
        json={"ticket": "ticket-value-1234567890"},
    )
    assert ex.status_code == 200
    body = ex.json()
    assert "access_token" in body
    assert "refresh_token" in body


@pytest.mark.asyncio
async def test_unlink_vk_blocked_without_password(client: AsyncClient) -> None:
    user = SimpleNamespace(
        id=3,
        is_active=True,
        status="active",
        password_hash=None,
    )
    identity = SimpleNamespace(id=1, user_id=3, provider="vk")
    db = _mock_db(execute_values=[identity, 0])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    # Bypass get_current_user
    from core_api.auth.deps import get_current_user

    app.dependency_overrides[get_current_user] = lambda: user

    response = await client.delete("/api/v1/me/identities/vk")
    assert response.status_code == 400
    assert "единственный" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_list_identities(client: AsyncClient) -> None:
    user = SimpleNamespace(id=3, is_active=True, status="active")
    identity = SimpleNamespace(
        id=1,
        provider="vk",
        provider_user_id="42",
        email="a@b.c",
        created_at=datetime.now(UTC),
    )
    db = _mock_db(execute_values=[_FakeResult(scalars_list=[identity])])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db
    from core_api.auth.deps import get_current_user

    app.dependency_overrides[get_current_user] = lambda: user

    response = await client.get("/api/v1/me/identities")
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["provider"] == "vk"
