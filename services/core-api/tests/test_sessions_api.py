"""API tests for session management endpoints."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.main import app
from core_api.models import UserSession
from core_api.settings import Settings, get_settings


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


@pytest.mark.asyncio
async def test_revoke_session_publishes_realtime_event(client: AsyncClient) -> None:
    user = _sample_user()
    session = _session_row(session_id=42)

    async def _override_user() -> SimpleNamespace:
        return user

    app.dependency_overrides[get_current_user] = _override_user

    db = AsyncMock()
    db.commit = AsyncMock()

    async def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db

    with (
        patch(
            "core_api.api.auth.deactivate_session",
            new_callable=AsyncMock,
            return_value=session,
        ) as deactivate_mock,
        patch(
            "core_api.api.auth.publish_session_revoked",
            new_callable=AsyncMock,
        ) as publish_mock,
    ):
        response = await client.delete("/api/v1/me/sessions/42")

    app.dependency_overrides.clear()

    assert response.status_code == 204
    deactivate_mock.assert_awaited_once_with(
        db,
        user_id=user.id,
        session_id=42,
    )
    db.commit.assert_awaited_once()
    publish_mock.assert_awaited_once_with(user.id, session_id=42)


@pytest.mark.asyncio
async def test_revoke_other_sessions_publishes_realtime_event(
    client: AsyncClient,
) -> None:
    user = _sample_user()
    settings = Settings(jwt_secret="test-secret-for-unit-tests-only")

    async def _override_user() -> SimpleNamespace:
        return user

    async def _override_settings() -> Settings:
        return settings

    app.dependency_overrides[get_current_user] = _override_user
    app.dependency_overrides[get_settings] = _override_settings

    db = AsyncMock()
    db.commit = AsyncMock()

    async def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db

    from core_api.auth.security import create_access_token

    access_token, _ = create_access_token(
        user_id=user.id,
        session_id=7,
        settings=settings,
    )

    with (
        patch(
            "core_api.api.auth.deactivate_user_sessions",
            new_callable=AsyncMock,
            return_value=2,
        ) as deactivate_mock,
        patch(
            "core_api.api.auth.publish_other_sessions_revoked",
            new_callable=AsyncMock,
        ) as publish_mock,
    ):
        response = await client.post(
            "/api/v1/me/sessions/revoke-others",
            headers={"Authorization": f"Bearer {access_token}"},
        )

    app.dependency_overrides.clear()

    assert response.status_code == 204
    deactivate_mock.assert_awaited_once_with(
        db,
        user_id=user.id,
        except_session_id=7,
    )
    db.commit.assert_awaited_once()
    publish_mock.assert_awaited_once_with(user.id, keep_session_id=7)
