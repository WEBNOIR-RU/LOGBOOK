"""Tests for public GET /api/v1/plans."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.db import get_db
from core_api.main import app


@pytest.fixture
def override_plans_db() -> Generator[None, None, None]:
    free = SimpleNamespace(
        id=1,
        slug="free",
        title="Free",
        price_rub_month=0,
        description="Demo",
        sort_order=10,
        badge=None,
        features=["A", "B"],
        is_active=True,
        is_public=True,
        limits=[
            SimpleNamespace(limit_key="max_audio_hours_month", limit_value=3),
        ],
    )
    owner = SimpleNamespace(
        id=5,
        slug="owner",
        title="Владелец",
        price_rub_month=0,
        description="Internal",
        sort_order=100,
        badge=None,
        features=[],
        is_active=True,
        is_public=False,
        limits=[],
    )

    class _Result:
        def scalars(self) -> _Result:
            return self

        def unique(self) -> _Result:
            return self

        def all(self) -> list[SimpleNamespace]:
            # Endpoint already filters is_public in SQL; return only public rows.
            return [free]

    session = AsyncMock()
    session.execute = AsyncMock(return_value=_Result())

    async def _db() -> AsyncIterator[AsyncMock]:
        yield session

    app.dependency_overrides[get_db] = _db
    yield
    app.dependency_overrides.clear()
    _ = owner  # document that private plans stay out of the public list


@pytest.fixture
async def client(
    override_plans_db: None,
) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as http:
        yield http


@pytest.mark.asyncio
async def test_list_public_plans(client: AsyncClient) -> None:
    response = await client.get("/api/v1/plans")
    assert response.status_code == 200
    body = response.json()
    assert "items" in body
    assert len(body["items"]) == 1
    assert body["items"][0]["slug"] == "free"
    assert body["items"][0]["features"] == ["A", "B"]
    assert body["items"][0]["limits"][0]["limit_key"] == "max_audio_hours_month"
