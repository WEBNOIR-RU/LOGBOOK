"""Tests for profile name update and email-change OTP API."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import get_current_user
from core_api.auth.registration import hash_otp_code, otp_expires_at
from core_api.db import get_db
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-profile-api",
    environment="development",
)


class _FakeResult:
    def __init__(self, value: Any) -> None:
        self._value = value

    def scalar_one_or_none(self) -> Any:
        return self._value


def _user(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 1,
        "login": "LB_A7K2M9X4",
        "email": "old@example.com",
        "name": "Город",
        "surname": "Москва",
        "status": "active",
        "avatar_url": "",
        "is_active": True,
        "plan_id": 1,
        "marketing_opt_in": False,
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


def _mock_db(*, execute_values: list[Any] | None = None) -> MagicMock:
    db = MagicMock()
    values = execute_values or []
    db.execute = AsyncMock(side_effect=[_FakeResult(v) for v in values])
    db.commit = AsyncMock()
    db.flush = AsyncMock()
    db.refresh = AsyncMock()
    db.delete = AsyncMock()
    db.add = MagicMock()
    return db


@pytest.mark.asyncio
async def test_update_profile_name(client: AsyncClient) -> None:
    user = _user()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.patch(
        "/api/v1/me",
        json={"name": "Тимофей", "surname": "Макаренко"},
    )
    assert response.status_code == 200
    assert user.name == "Тимофей"
    assert user.surname == "Макаренко"
    assert response.json()["name"] == "Тимофей"
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_email_change_start_returns_dev_code(client: AsyncClient) -> None:
    user = _user()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(execute_values=[None, None])  # not taken, no challenge

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/me/email/change",
        json={"email": "new@example.com"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["email"] == "new@example.com"
    assert body["expires_in_seconds"] == 900
    assert body["dev_code"] is not None
    assert db.add.called


@pytest.mark.asyncio
async def test_email_change_rejects_same_email(client: AsyncClient) -> None:
    user = _user(email="same@example.com")

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/me/email/change",
        json={"email": "same@example.com"},
    )
    assert response.status_code == 400


@pytest.mark.asyncio
async def test_email_change_verify_rejects_expired(client: AsyncClient) -> None:
    user = _user()
    challenge = SimpleNamespace(
        user_id=1,
        new_email="new@example.com",
        code_hash=hash_otp_code("123456", secret=TEST_SETTINGS.jwt_secret),
        expires_at=datetime.now(UTC) - timedelta(minutes=1),
        verify_attempts=0,
    )

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(execute_values=[challenge])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/me/email/verify",
        json={"email": "new@example.com", "code": "123456"},
    )
    assert response.status_code == 410


@pytest.mark.asyncio
async def test_email_change_verify_rejects_bad_code(client: AsyncClient) -> None:
    user = _user()
    challenge = SimpleNamespace(
        user_id=1,
        new_email="new@example.com",
        code_hash=hash_otp_code("123456", secret=TEST_SETTINGS.jwt_secret),
        expires_at=otp_expires_at(),
        verify_attempts=0,
    )

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db(execute_values=[challenge])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/me/email/verify",
        json={"email": "new@example.com", "code": "000000"},
    )
    assert response.status_code == 400
    assert challenge.verify_attempts == 1
