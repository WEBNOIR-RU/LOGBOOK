"""API tests for session management endpoints."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.main import app
from core_api.models import UserSession


@pytest.fixture
def client() -> AsyncClient:
    transport = ASGITransport(app=app)
    return AsyncClient(transport=transport, base_url="http://test")


def _sample_user(*, user_id: int = 1) -> SimpleNamespace:
    return SimpleNamespace(
        id=user_id,
        login="LB_A7K2M9X4",
        email="user@example.com",
        name="Anna",
        surname="Kim",
        status="active",
        avatar_url="",
        is_active=True,
        plan_id=1,
        marketing_opt_in=False,
        terms_accepted_at=None,
        password_hash="hash",
    )


def _session_row(*, session_id: int = 10, user_id: int = 1) -> UserSession:
    now = datetime.now(UTC).replace(tzinfo=None)
    return UserSession(
        id=session_id,
        user_id=user_id,
        refresh_token="refresh-token",
        device_info="Mozilla/5.0 Chrome",
        ip_address="127.0.0.1",
        is_active=True,
        created_at=now,
        last_active=now,
    )


@pytest.mark.asyncio
async def test_list_sessions_returns_active_rows(client: AsyncClient) -> None:
    user = _sample_user()
    session = _session_row()

    async def _override_user() -> SimpleNamespace:
        return user

    app.dependency_overrides[get_current_user] = _override_user

    db = AsyncMock()
    result = MagicMock()
    result.scalars.return_value.all.return_value = [session]
    db.execute = AsyncMock(return_value=result)

    async def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db

    response = await client.get(
        "/api/v1/me/sessions",
        headers={"Authorization": "Bearer test-token"},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["id"] == 10
    assert body[0]["device_label"]
    assert body[0]["is_current"] is False
