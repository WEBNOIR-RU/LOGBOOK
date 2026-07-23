"""Gateway SSE proxy tests."""

from __future__ import annotations

from collections.abc import AsyncIterator
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from httpx import ASGITransport, AsyncClient

from api_gateway.main import app


class _ChunkedStream(httpx.AsyncByteStream):
    def __init__(self, chunks: list[bytes]) -> None:
        self._chunks = chunks

    async def __aiter__(self) -> AsyncIterator[bytes]:
        for chunk in self._chunks:
            yield chunk


@pytest.fixture
async def gateway_client() -> AsyncIterator[AsyncClient]:
    supervisor = MagicMock()
    supervisor.connected = True
    supervisor.topology = MagicMock()
    supervisor.start = AsyncMock()
    supervisor.stop = AsyncMock()

    redis_client = MagicMock()
    redis_client.ping = AsyncMock(return_value=True)
    redis_client.aclose = AsyncMock()

    http_client = MagicMock()
    http_client.aclose = AsyncMock()
    http_client.get = AsyncMock(return_value=MagicMock(status_code=200))

    with (
        patch("api_gateway.main.BrokerSupervisor", return_value=supervisor),
        patch(
            "api_gateway.main.redis.from_url",
            return_value=redis_client,
        ),
    ):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            app.state.http = http_client
            app.state.sse_http = MagicMock()
            app.state.settings = MagicMock(core_api_url="http://core-api:8000")
            yield client


@pytest.mark.asyncio
async def test_sse_proxy_streams_chunks_without_buffering(
    gateway_client: AsyncClient,
) -> None:
    chunks = [
        b"event: connected\ndata: {}\n\n",
        b'data: {"type":"notification.created","payload":{"notification_id":1}}\n\n',
    ]
    upstream = httpx.Response(
        200,
        headers={"content-type": "text/event-stream"},
        stream=_ChunkedStream(chunks),
        request=httpx.Request("GET", "http://core-api:8000/api/v1/events/stream"),
    )

    sse_http = MagicMock()
    sse_http.build_request = MagicMock(
        return_value=httpx.Request("GET", "/api/v1/events/stream"),
    )
    sse_http.send = AsyncMock(return_value=upstream)
    app.state.sse_http = sse_http

    received: list[bytes] = []
    async with gateway_client.stream(
        "GET",
        "/api/v1/events/stream",
        headers={"Authorization": "Bearer token"},
    ) as response:
        assert response.status_code == 200
        assert response.headers.get("x-accel-buffering") == "no"
        async for chunk in response.aiter_bytes():
            received.append(chunk)

    assert b"".join(received) == b"".join(chunks)
    sse_http.send.assert_awaited_once()
