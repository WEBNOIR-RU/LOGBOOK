"""Unit tests for auth dependencies."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from core_api.auth.deps import _user_from_access_token
from core_api.auth.security import create_access_token
from core_api.models import RevokedAccessJti, UserSession
from core_api.settings import Settings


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


@pytest.mark.asyncio
async def test_user_from_access_token_rejects_inactive_session() -> None:
    settings = Settings(jwt_secret="test-secret-for-unit-tests-only")
    token, _ = create_access_token(user_id=1, session_id=55, settings=settings)

    user = _sample_user()
    inactive_session = UserSession(
        id=55,
        user_id=1,
        refresh_token="refresh",
        device_info="Chrome",
        ip_address="127.0.0.1",
        is_active=False,
        created_at=datetime.now(UTC).replace(tzinfo=None),
        last_active=datetime.now(UTC).replace(tzinfo=None),
    )

    db = AsyncMock()
    user_result = MagicMock()
    user_result.scalar_one_or_none.return_value = user
    db.execute = AsyncMock(return_value=user_result)

    async def _fake_get(model: type, key: object) -> object | None:
        if model is RevokedAccessJti:
            return None
        if model is UserSession:
            return inactive_session
        return None

    db.get = AsyncMock(side_effect=_fake_get)

    with pytest.raises(HTTPException) as exc_info:
        await _user_from_access_token(token, settings, db)

    assert exc_info.value.status_code == 401
    assert exc_info.value.detail == "Сессия завершена"
