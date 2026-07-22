"""Health tests."""

from __future__ import annotations

from collections.abc import Iterator
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from notifications.main import app


@pytest.fixture
def client() -> Iterator[TestClient]:
    """HTTP client with broker mocked (no live RabbitMQ)."""
    supervisor = MagicMock()
    supervisor.connected = True
    supervisor.topology = MagicMock()
    with (
        patch(
            "notifications.main.boot_worker",
            new=AsyncMock(return_value=supervisor),
        ),
        patch(
            "notifications.main.shutdown_worker",
            new=AsyncMock(),
        ),
        TestClient(app) as test_client,
    ):
        yield test_client


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "notifications"
    assert body["status"] == "ok"
    assert body["rabbitmq"] is True
