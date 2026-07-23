"""Tests for authenticated SSE stream."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import resolve_stream_user
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-sse",
    environment="development",
)


@pytest.fixture
def override_settings() -> Generator[None, None, None]:
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    yield
    app.dependency_overrides.pop(get_settings, None)


@pytest.fixture
async def client(override_settings: None) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_event_stream_requires_auth(client: AsyncClient) -> None:
    response = await client.get("/api/v1/events/stream")
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_event_stream_uses_redis_not_request_db(client: AsyncClient) -> None:
    user = SimpleNamespace(id=42, is_active=True)

    async def _user() -> SimpleNamespace:
        return user

    app.dependency_overrides[resolve_stream_user] = _user

    messages = [
        None,
        {"type": "message", "data": b'{"type":"ping","payload":{}}'},
    ]

    pubsub = MagicMock()
    pubsub.subscribe = AsyncMock()
    pubsub.unsubscribe = AsyncMock()
    pubsub.close = AsyncMock()
    pubsub.get_message = AsyncMock(side_effect=messages)

    redis_client = MagicMock()
    redis_client.pubsub = MagicMock(return_value=pubsub)

    with patch(
        "core_api.api.events.get_redis",
        new=AsyncMock(return_value=redis_client),
    ):
        async with client.stream("GET", "/api/v1/events/stream") as response:
            assert response.status_code == 200
            assert "text/event-stream" in response.headers.get("content-type", "")
            chunks: list[bytes] = []
            async for chunk in response.aiter_bytes():
                chunks.append(chunk)
                if len(chunks) >= 2:
                    break

    body = b"".join(chunks).decode("utf-8")
    assert "event: connected" in body
    assert '"type":"ping"' in body
    pubsub.subscribe.assert_awaited_once_with("user:42")
