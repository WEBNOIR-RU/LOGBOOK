"""API tests for web push subscription routes."""

from __future__ import annotations

from collections.abc import AsyncGenerator
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.main import app
from core_api.settings import Settings, get_settings


@pytest.fixture
def client() -> AsyncClient:
    transport = ASGITransport(app=app)
    return AsyncClient(transport=transport, base_url="http://test")


def _user() -> SimpleNamespace:
    return SimpleNamespace(id=1, is_active=True)


@pytest.mark.asyncio
async def test_vapid_public_key_returns_configured_key(client: AsyncClient) -> None:
    async def _settings() -> Settings:
        return Settings(
            jwt_secret="test-secret",
            vapid_public_key="test-public",
            vapid_private_key="test-private",
        )

    app.dependency_overrides[get_settings] = _settings
    response = await client.get("/api/v1/push/vapid-public-key")
    app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()["public_key"] == "test-public"


@pytest.mark.asyncio
async def test_upsert_push_subscription(client: AsyncClient) -> None:
    async def _current() -> SimpleNamespace:
        return _user()

    app.dependency_overrides[get_current_user] = _current

    db = AsyncMock()
    result = MagicMock()
    result.scalar_one_or_none.return_value = None
    db.execute = AsyncMock(return_value=result)
    db.add = MagicMock()
    db.commit = AsyncMock()

    async def _db() -> AsyncGenerator[AsyncMock, None]:
        yield db

    app.dependency_overrides[get_db] = _db

    response = await client.put(
        "/api/v1/push/subscriptions",
        json={
            "endpoint": "https://push.example/abc",
            "p256dh": "key",
            "auth": "secret",
        },
        headers={"User-Agent": "Test"},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 204
    db.add.assert_called_once()
    db.commit.assert_awaited_once()
