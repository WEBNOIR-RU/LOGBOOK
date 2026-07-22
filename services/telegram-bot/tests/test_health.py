"""Health and handler tests for telegram-bot."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from telegram_bot.main import app


@pytest.fixture
def client() -> Iterator[TestClient]:
    """HTTP client with broker + bot mocked (no live RabbitMQ / Telegram)."""
    supervisor = MagicMock()
    supervisor.connected = True
    supervisor.topology = MagicMock()
    bot = MagicMock()

    with (
        patch(
            "telegram_bot.main.BrokerSupervisor",
            return_value=supervisor,
        ),
        patch(
            "telegram_bot.main.TelegramBot",
            return_value=bot,
        ),
        patch(
            "telegram_bot.main.DocumentTracker",
        ),
        patch(
            "telegram_bot.main.UserSessions",
        ),
        patch(
            "telegram_bot.main.LogBookClient",
        ),
        patch(
            "telegram_bot.main.set_send_message_impl",
        ),
        patch(
            "telegram_bot.main.configure_logging",
        ),
        TestClient(app) as test_client,
    ):
        yield test_client


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "telegram-bot"
    assert "rabbitmq" in body
    assert body["transport"] == "rabbitmq"


@pytest.mark.asyncio
async def test_handler_ping() -> None:
    from telegram_bot.handler import make_handler

    topology = MagicMock()
    settings = MagicMock()
    settings.service_name = "telegram-bot"
    handler = make_handler(topology, settings)
    message = MagicMock()
    message.routing_key = "telegram-bot.ping"

    with patch(
        "telegram_bot.handler.publish_action_done",
        new_callable=AsyncMock,
    ) as done:
        await handler(
            {
                "action": "ping",
                "correlation_id": "c1",
                "payload": {"hello": True},
            },
            message,
        )
        done.assert_awaited_once()
        kwargs = done.await_args.kwargs
        assert kwargs["action"] == "ping"
        assert kwargs["payload"]["accepted"] is True


@pytest.mark.asyncio
async def test_handler_unknown_action() -> None:
    from telegram_bot.handler import make_handler

    topology = MagicMock()
    settings = MagicMock()
    settings.service_name = "telegram-bot"
    handler = make_handler(topology, settings)
    message = MagicMock()
    message.routing_key = "telegram-bot.nope"

    with patch(
        "telegram_bot.handler.publish_action_failed",
        new_callable=AsyncMock,
    ) as failed:
        await handler(
            {"action": "nope", "correlation_id": "c2", "payload": {}},
            message,
        )
        failed.assert_awaited_once()
        assert failed.await_args.kwargs["payload"]["ok"] is False


@pytest.mark.asyncio
async def test_sessions_roundtrip() -> None:
    import json

    from telegram_bot.sessions import UserSessions

    sessions = UserSessions("redis://localhost:6379/0")

    with patch.object(sessions, "_client") as mock_redis:
        mock_redis.get = AsyncMock(return_value=None)
        mock_redis.set = AsyncMock()
        mock_redis.delete = AsyncMock()

        data: dict[str, Any] = {
            "access_token": "tok",
            "refresh_token": "ref",
            "ws_id": 1,
            "email": "test@example.com",
            "lang": "ru",
        }
        await sessions.save(42, data)

        mock_redis.get = AsyncMock(
            return_value=json.dumps(data, ensure_ascii=False)
        )
        result = await sessions.get(42)
        assert result is not None
        assert result["email"] == "test@example.com"

        await sessions.delete(42)


@pytest.mark.asyncio
async def test_api_client_login_error() -> None:
    import httpx
    from telegram_bot.api_client import LogBookClient

    client = LogBookClient("http://test:8000")
    client._client = MagicMock()
    client._client.is_closed = False
    client._client.post = AsyncMock(
        side_effect=httpx.HTTPStatusError(
            "nope",
            request=MagicMock(),
            response=MagicMock(status_code=401),
        )
    )

    result = await client.login("test@test.com", "wrong")
    assert result is None
    await client.close()
