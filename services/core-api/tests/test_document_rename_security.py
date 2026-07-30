"""Tests for document PATCH title validation and rate limiting."""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.main import app
from core_api.schemas import DocumentMove
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-document-rename-security",
    environment="development",
    document_patch_rate_limit=3,
    document_patch_rate_window_seconds=60,
)


class _FakeResult:
    def __init__(self, *, one: Any = None, many: list[Any] | None = None) -> None:
        self._one = one
        self._many = many or []

    def scalar_one_or_none(self) -> Any:
        return self._one

    def scalars(self) -> _FakeResult:
        return self

    def unique(self) -> _FakeResult:
        return self

    def all(self) -> list[Any]:
        return list(self._many)


def _user(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 1,
        "login": "LB_OWNER01",
        "email": "owner@example.com",
        "name": "Owner",
        "surname": "Test",
        "status": "active",
        "avatar_url": "",
        "is_active": True,
        "plan_id": 1,
        "marketing_opt_in": False,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _document(**overrides: Any) -> SimpleNamespace:
    now = datetime.now(UTC).replace(tzinfo=None)
    base = {
        "id": 77,
        "workspace_id": 10,
        "folder_id": None,
        "title": "Протокол",
        "status": "ready",
        "created_at": now,
        "updated_at": now,
        "report_type_id": None,
        "creator_id": 1,
        "transcription": None,
        "report": None,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


@pytest.fixture
async def client() -> AsyncIterator[AsyncClient]:
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


def test_document_move_rejects_control_chars_in_title() -> None:
    with pytest.raises(ValidationError):
        DocumentMove(title="hello\nworld")
    with pytest.raises(ValidationError):
        DocumentMove(title="bad\x00name")
    with pytest.raises(ValidationError):
        DocumentMove(title="   ")
    ok = DocumentMove(title="  Нормальное название  ")
    assert ok.title == "Нормальное название"


@pytest.mark.asyncio
async def test_rename_rate_limited(client: AsyncClient) -> None:
    owner = _user()
    document = _document()

    async def _current() -> SimpleNamespace:
        return owner

    db = MagicMock()
    db.execute = AsyncMock(
        side_effect=[
            _FakeResult(one=document),
            _FakeResult(one=owner.id),
            _FakeResult(one=owner.id),
            _FakeResult(many=[]),
        ]
    )
    db.commit = AsyncMock()
    db.refresh = AsyncMock()
    db.get = AsyncMock(return_value=None)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    with patch(
        "core_api.api.workspaces.enforce_rate_limit",
        new=AsyncMock(
            side_effect=Exception("should use RateLimitExceeded"),
        ),
    ):
        from logbook_common.rate_limit import RateLimitExceeded

        with patch(
            "core_api.api.workspaces.enforce_rate_limit",
            new=AsyncMock(
                side_effect=RateLimitExceeded(
                    "Слишком много изменений файлов. Подождите минуту."
                )
            ),
        ):
            response = await client.patch(
                "/api/v1/documents/77",
                json={"title": "Новое"},
            )
    assert response.status_code == 429
