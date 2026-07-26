"""API tests for avatar upload, serve, and delete."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.main import app
from core_api.media import build_avatar_key
from core_api.settings import Settings, get_settings


def _jpeg_bytes(*, width: int = 640, height: int = 480) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (width, height), color="blue").save(buf, format="JPEG")
    return buf.getvalue()


def _user(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 1,
        "login": "LB_A7K2M9X4",
        "email": "user@example.com",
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
def media_root(tmp_path: Path) -> Path:
    root = tmp_path / "media"
    root.mkdir()
    return root


@pytest.fixture
def override_settings(media_root: Path) -> Generator[Settings, None, None]:
    settings = Settings(
        jwt_secret="test-secret-for-avatar-api",
        environment="development",
        media_root=str(media_root),
    )
    app.dependency_overrides[get_settings] = lambda: settings
    yield settings
    app.dependency_overrides.pop(get_settings, None)


@pytest.fixture
async def client(override_settings: Settings) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


def _mock_db() -> MagicMock:
    db = MagicMock()
    db.commit = AsyncMock()
    db.refresh = AsyncMock()
    db.execute = AsyncMock()
    return db


@pytest.mark.asyncio
async def test_upload_avatar_saves_webp_and_sets_url(
    client: AsyncClient,
    media_root: Path,
) -> None:
    user = _user()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/me/avatar",
        files={"file": ("photo.jpg", _jpeg_bytes(), "image/jpeg")},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["avatar_url"].startswith("/api/v1/users/1/avatar?v=")
    assert user.avatar_url.startswith("/api/v1/users/1/avatar?v=")
    path = media_root / build_avatar_key(1)
    assert path.is_file()
    img = Image.open(path)
    assert img.format == "WEBP"
    assert img.size == (256, 256)
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_upload_avatar_rejects_non_image(client: AsyncClient) -> None:
    user = _user()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/me/avatar",
        files={"file": ("x.txt", b"hello", "text/plain")},
    )
    assert response.status_code == 400
    assert user.avatar_url == ""


@pytest.mark.asyncio
async def test_upload_avatar_rejects_oversized(client: AsyncClient) -> None:
    user = _user()

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    huge = b"x" * (5 * 1024 * 1024 + 1)
    response = await client.post(
        "/api/v1/me/avatar",
        files={"file": ("big.jpg", huge, "image/jpeg")},
    )
    assert response.status_code == 400


@pytest.mark.asyncio
async def test_get_avatar_returns_webp_without_auth(
    client: AsyncClient,
    media_root: Path,
) -> None:
    key = build_avatar_key(1)
    path = media_root / key
    path.parent.mkdir(parents=True)
    Image.new("RGB", (256, 256), color="green").save(path, format="WEBP")

    response = await client.get("/api/v1/users/1/avatar")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("image/webp")
    assert "cache-control" in response.headers
    img = Image.open(BytesIO(response.content))
    assert img.format == "WEBP"


@pytest.mark.asyncio
async def test_get_avatar_404_when_missing(client: AsyncClient) -> None:
    response = await client.get("/api/v1/users/99/avatar")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_delete_avatar_clears_file_and_url(
    client: AsyncClient,
    media_root: Path,
) -> None:
    user = _user(avatar_url="/api/v1/users/1/avatar")
    key = build_avatar_key(1)
    path = media_root / key
    path.parent.mkdir(parents=True)
    path.write_bytes(b"webp-bytes")

    async def _current() -> SimpleNamespace:
        return user

    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/me/avatar")
    assert response.status_code == 200
    assert response.json()["avatar_url"] == ""
    assert user.avatar_url == ""
    assert not path.exists()
