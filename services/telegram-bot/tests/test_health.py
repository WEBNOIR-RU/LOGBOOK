"""Health and handler tests for telegram-bot."""

from __future__ import annotations

import json
from collections.abc import Iterator
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

from telegram_bot.main import app


@pytest.fixture
def client() -> Iterator[TestClient]:
    """HTTP client with broker + bot mocked (no live RabbitMQ / Telegram)."""
    supervisor = MagicMock()
    supervisor.connected = True
    supervisor.topology = MagicMock()
    supervisor.start = AsyncMock()
    supervisor.stop = AsyncMock()
    bot = MagicMock()
    bot.start = AsyncMock()
    bot.stop = AsyncMock()
    sessions = MagicMock()
    sessions.close = AsyncMock()
    api_client = MagicMock()
    api_client.close = AsyncMock()
    tracker = MagicMock()
    tracker.stop = AsyncMock()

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
            return_value=tracker,
        ),
        patch(
            "telegram_bot.main.UserSessions",
            return_value=sessions,
        ),
        patch(
            "telegram_bot.main.LogBookClient",
            return_value=api_client,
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


def test_lifespan_without_token() -> None:
    """Empty TELEGRAM_BOT_TOKEN must not crash startup (compose smoke / CI)."""
    supervisor = MagicMock()
    supervisor.connected = True
    supervisor.topology = MagicMock()
    supervisor.start = AsyncMock()
    supervisor.stop = AsyncMock()
    sessions = MagicMock()
    sessions.close = AsyncMock()
    api_client = MagicMock()
    api_client.close = AsyncMock()
    tracker = MagicMock()
    tracker.stop = AsyncMock()
    tracker.start = AsyncMock()

    settings = MagicMock()
    settings.service_name = "telegram-bot"
    settings.log_level = "INFO"
    settings.telegram_bot_token = ""
    settings.telegram_proxy = None
    settings.public_app_url = "http://localhost:5173"
    settings.redis_url = "redis://localhost:6379/0"
    settings.api_gateway_url = "http://api-gateway:8000"
    settings.telegram_bot_internal_secret = ""
    settings.rabbitmq_url = "amqp://guest:guest@localhost/"
    settings.polling_fallback_seconds = 300

    with (
        patch("telegram_bot.main.get_settings", return_value=settings),
        patch("telegram_bot.main.BrokerSupervisor", return_value=supervisor),
        patch(
            "telegram_bot.main.TelegramBot",
            side_effect=AssertionError("bot must not start without token"),
        ) as bot_ctor,
        patch("telegram_bot.main.DocumentTracker", return_value=tracker),
        patch("telegram_bot.main.UserSessions", return_value=sessions),
        patch("telegram_bot.main.LogBookClient", return_value=api_client),
        patch("telegram_bot.main.set_send_message_impl") as set_send,
        patch("telegram_bot.main.configure_logging"),
        TestClient(app) as test_client,
    ):
        response = test_client.get("/health")
        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "degraded"
        assert body["telegram_token_set"] is False
        bot_ctor.assert_not_called()
        set_send.assert_not_called()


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
    from telegram_bot.sessions import UserSessions

    sessions = UserSessions("redis://localhost:6379/0")
    redis = MagicMock()
    redis.get = AsyncMock(return_value=None)
    redis.set = AsyncMock()
    redis.delete = AsyncMock()

    data: dict[str, Any] = {
        "access_token": "tok",
        "refresh_token": "ref",
        "ws_id": 1,
        "email": "test@example.com",
        "lang": "ru",
    }

    with patch.object(sessions, "_client", new=AsyncMock(return_value=redis)):
        await sessions.save(42, data)
        redis.get = AsyncMock(return_value=json.dumps(data, ensure_ascii=False))
        result = await sessions.get(42)
        assert result is not None
        assert result["email"] == "test@example.com"
        await sessions.delete(42)


@pytest.mark.asyncio
async def test_api_client_session_error() -> None:
    from telegram_bot.api_client import LogBookClient

    client = LogBookClient("http://test:8000", bot_secret="secret")
    http = MagicMock()
    http.is_closed = False
    http.aclose = AsyncMock()
    response = MagicMock(status_code=404, text="not linked")
    response.json = MagicMock(return_value={"detail": "Telegram не привязан"})
    http.post = AsyncMock(
        side_effect=httpx.HTTPStatusError(
            "nope",
            request=MagicMock(),
            response=response,
        )
    )
    client._client = http

    result = await client.telegram_session(telegram_user_id="123")
    assert result is not None
    assert result.get("_error") is True
    assert result.get("status") == 404
    await client.close()
