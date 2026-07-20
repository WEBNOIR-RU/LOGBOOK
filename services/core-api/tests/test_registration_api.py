"""API-level registration flow tests with dependency overrides."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.registration import hash_otp_code, otp_expires_at
from core_api.auth.security import hash_password
from core_api.db import get_db
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-registration-api",
    environment="development",
)


class _FakeResult:
    def __init__(self, value: Any) -> None:
        self._value = value

    def scalar_one_or_none(self) -> Any:
        return self._value


@pytest.fixture
def override_settings() -> Generator[None, None, None]:
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    yield
    app.dependency_overrides.pop(get_settings, None)


@pytest.fixture
async def client(
    override_settings: None,
) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


def _mock_db(*, execute_values: list[Any]) -> MagicMock:
    db = MagicMock()
    db.execute = AsyncMock(side_effect=[_FakeResult(v) for v in execute_values])
    db.commit = AsyncMock()
    db.flush = AsyncMock()
    db.delete = AsyncMock()
    db.add = MagicMock()
    db.rollback = AsyncMock()
    return db


@pytest.mark.asyncio
async def test_register_start_returns_dev_code(client: AsyncClient) -> None:
    db = _mock_db(execute_values=[None, None])  # no user, no challenge

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/auth/register",
        json={"email": "new.user@example.com", "password": "Secret123!"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["email"] == "new.user@example.com"
    assert body["expires_in_seconds"] == 900
    assert body["dev_code"] is not None
    assert len(body["dev_code"]) == 6
    assert db.add.called
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_register_start_conflict_when_user_exists(client: AsyncClient) -> None:
    db = _mock_db(execute_values=[1])  # existing user id

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/auth/register",
        json={"email": "taken@example.com", "password": "Secret123!"},
    )
    assert response.status_code == 409


@pytest.mark.asyncio
async def test_register_verify_rejects_expired_code(client: AsyncClient) -> None:
    challenge = SimpleNamespace(
        email="new.user@example.com",
        code_hash=hash_otp_code("123456", secret=TEST_SETTINGS.jwt_secret),
        password_hash=hash_password("Secret123!"),
        marketing_opt_in=False,
        expires_at=datetime.now(UTC) - timedelta(minutes=1),
        verify_attempts=0,
    )
    db = _mock_db(execute_values=[challenge])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/auth/register/verify",
        json={"email": "new.user@example.com", "code": "123456"},
    )
    assert response.status_code == 410
    assert response.json()["detail"] == "Срок действия кода истёк"


@pytest.mark.asyncio
async def test_register_verify_rejects_bad_code(client: AsyncClient) -> None:
    challenge = SimpleNamespace(
        email="new.user@example.com",
        code_hash=hash_otp_code("123456", secret=TEST_SETTINGS.jwt_secret),
        password_hash=hash_password("Secret123!"),
        marketing_opt_in=False,
        expires_at=otp_expires_at(),
        verify_attempts=0,
    )
    db = _mock_db(execute_values=[challenge])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/auth/register/verify",
        json={"email": "new.user@example.com", "code": "000000"},
    )
    assert response.status_code == 400
    assert challenge.verify_attempts == 1
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_register_start_hides_dev_code_in_production(
    client: AsyncClient,
) -> None:
    prod = Settings(
        jwt_secret="test-secret-for-registration-api",
        environment="production",
    )
    app.dependency_overrides[get_settings] = lambda: prod
    db = _mock_db(execute_values=[None, None])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/auth/register",
        json={"email": "prod.user@example.com", "password": "Secret123!"},
    )
    assert response.status_code == 200
    assert response.json()["dev_code"] is None
