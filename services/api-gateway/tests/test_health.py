"""Gateway health tests."""

from __future__ import annotations

from collections.abc import Iterator
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from api_gateway.main import app


@pytest.fixture
def client() -> Iterator[TestClient]:
    """HTTP client with broker/redis mocked (no live RabbitMQ/Redis)."""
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
    http_client.get = AsyncMock(
        return_value=MagicMock(status_code=200),
    )

    with (
        patch(
            "api_gateway.main.BrokerSupervisor",
            return_value=supervisor,
        ),
        patch(
            "api_gateway.main.redis.from_url",
            return_value=redis_client,
        ),
        patch(
            "api_gateway.main.httpx.AsyncClient",
            return_value=http_client,
        ),
        TestClient(app) as test_client,
    ):
        yield test_client


def test_api_status(client: TestClient) -> None:
    response = client.get("/api/v1/status")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "api-gateway"
    assert "message" in body
    assert "workers" not in body


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "api-gateway"
    assert body["status"] == "ok"
    assert body["redis"] is True
    assert body["rabbitmq"] is True
    assert body["core_api"] is True
