"""API tests for GET /me including immutable account login."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import get_current_user
from core_api.main import app


def _sample_user(*, login: str = "LB_A7K2M9X4") -> SimpleNamespace:
    return SimpleNamespace(
        id=1,
        login=login,
        email="timofej.makarenko@mail.ru",
        name="Тимофей",
        surname="Макаренко",
        status="active",
        avatar_url="",
        is_active=True,
        plan_id=1,
        marketing_opt_in=False,
    )


@pytest.fixture
def override_current_user() -> Generator[None, None, None]:
    async def _user() -> SimpleNamespace:
        return _sample_user()

    app.dependency_overrides[get_current_user] = _user
    yield
    app.dependency_overrides.clear()


@pytest.fixture
async def client() -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_me_returns_login(
    client: AsyncClient,
    override_current_user: None,
) -> None:
    response = await client.get("/api/v1/me")
    assert response.status_code == 200
    body = response.json()
    assert body["login"] == "LB_A7K2M9X4"
    assert body["email"] == "timofej.makarenko@mail.ru"


@pytest.mark.asyncio
async def test_me_unauthorized_without_auth(client: AsyncClient) -> None:
    response = await client.get("/api/v1/me")
    assert response.status_code == 401
