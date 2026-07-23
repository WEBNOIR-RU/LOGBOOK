"""Tests for auth token validation and revoked-session rejection."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import _user_from_access_token
from core_api.auth.security import create_access_token, create_refresh_token
from core_api.db import get_db
from core_api.main import app
from core_api.models import RevokedAccessJti, UserSession
from core_api.settings import Settings, get_settings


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


def _inactive_session(
    *,
    session_id: int = 55,
    user_id: int = 1,
    refresh_token: str = "refresh",
) -> UserSession:
    now = datetime.now(UTC).replace(tzinfo=None)
    return UserSession(
        id=session_id,
        user_id=user_id,
        refresh_token=refresh_token,
        device_info="Chrome",
        ip_address="127.0.0.1",
        is_active=False,
        created_at=now,
        last_active=now,
    )


def _mock_db_for_token_validation(
    *,
    user: SimpleNamespace,
    session: UserSession | None = None,
) -> AsyncMock:
    db = AsyncMock()
    user_result = MagicMock()
    user_result.scalar_one_or_none.return_value = user
    db.execute = AsyncMock(return_value=user_result)

    async def _fake_get(model: type, key: object) -> object | None:
        if model is RevokedAccessJti:
            return None
        if model is UserSession:
            return session
        return None

    db.get = AsyncMock(side_effect=_fake_get)
    return db


@pytest.fixture
def client() -> AsyncClient:
    transport = ASGITransport(app=app)
    return AsyncClient(transport=transport, base_url="http://test")


@pytest.mark.asyncio
async def test_user_from_access_token_rejects_inactive_session() -> None:
    settings = Settings(jwt_secret="test-secret-for-unit-tests-only")
    token, _ = create_access_token(user_id=1, session_id=55, settings=settings)
    db = _mock_db_for_token_validation(
        user=_sample_user(),
        session=_inactive_session(),
    )

    with pytest.raises(HTTPException) as exc_info:
        await _user_from_access_token(token, settings, db)

    assert exc_info.value.status_code == 401
    assert exc_info.value.detail == "Сессия завершена"


@pytest.mark.asyncio
async def test_user_from_access_token_rejects_missing_session_id() -> None:
    settings = Settings(jwt_secret="test-secret-for-unit-tests-only")
    token, _ = create_access_token(user_id=1, session_id=None, settings=settings)
    db = _mock_db_for_token_validation(user=_sample_user())

    with pytest.raises(HTTPException) as exc_info:
        await _user_from_access_token(token, settings, db)

    assert exc_info.value.status_code == 401
    assert exc_info.value.detail == "Сессия недействительна"


@pytest.mark.asyncio
async def test_me_rejects_access_token_for_inactive_session(
    client: AsyncClient,
) -> None:
    settings = Settings(jwt_secret="test-secret-for-unit-tests-only")

    async def _override_settings() -> Settings:
        return settings

    app.dependency_overrides[get_settings] = _override_settings

    db = _mock_db_for_token_validation(
        user=_sample_user(),
        session=_inactive_session(),
    )

    async def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db

    token, _ = create_access_token(user_id=1, session_id=55, settings=settings)
    response = await client.get(
        "/api/v1/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 401
    assert response.json()["detail"] == "Сессия завершена"


@pytest.mark.asyncio
async def test_refresh_rejects_inactive_session(client: AsyncClient) -> None:
    settings = Settings(jwt_secret="test-secret-for-unit-tests-only")

    async def _override_settings() -> Settings:
        return settings

    app.dependency_overrides[get_settings] = _override_settings

    refresh_token, _ = create_refresh_token(
        user_id=1,
        session_id=55,
        settings=settings,
    )
    inactive_session = _inactive_session(refresh_token=refresh_token)

    db = AsyncMock()
    session_result = MagicMock()
    session_result.scalar_one_or_none.return_value = None
    db.execute = AsyncMock(return_value=session_result)
    db.get = AsyncMock(return_value=inactive_session)
    db.commit = AsyncMock()

    async def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db

    response = await client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_token},
    )

    app.dependency_overrides.clear()

    assert response.status_code == 401
    assert response.json()["detail"] == "Сессия не найдена"
