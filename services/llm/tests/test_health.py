"""Health and handler tests for llm."""

from __future__ import annotations

from collections.abc import Iterator
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient
from logbook_common.messaging import TransientBrokerError

from llm.handler import _handle_generate_report, make_handler
from llm.main import app
from llm.settings import Settings


@pytest.fixture
def client() -> Iterator[TestClient]:
    """HTTP client with broker supervisor mocked (no live RabbitMQ)."""
    supervisor = MagicMock()
    supervisor.connected = True
    supervisor.topology = MagicMock()
    with (
        patch("llm.main.boot_worker", new=AsyncMock(return_value=supervisor)),
        patch("llm.main.shutdown_worker", new=AsyncMock()),
        TestClient(app) as test_client,
    ):
        yield test_client


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "llm"
    assert body["provider"] == "routerai"
    assert "model" in body
    assert "routerai_configured" in body


@pytest.mark.asyncio
async def test_generate_report_missing_key() -> None:
    settings = Settings(routerai_api_key="")
    result = await _handle_generate_report(
        settings,
        {"transcript": "hello", "system_prompt": "Write a report"},
    )
    assert result["ok"] is False
    assert "ROUTERAI_API_KEY" in result["error"]


@pytest.mark.asyncio
async def test_generate_report_missing_transcript() -> None:
    settings = Settings(routerai_api_key="sk-test")
    result = await _handle_generate_report(
        settings,
        {"system_prompt": "Write a report"},
    )
    assert result["ok"] is False
    assert "transcript" in result["error"]


@pytest.mark.asyncio
async def test_generate_report_success() -> None:
    settings = Settings(
        routerai_api_key="sk-test",
        routerai_llm_model="openai/gpt-4o-mini",
    )
    mock_chat = AsyncMock(return_value="## Summary\n\nAll good.")
    with patch("llm.handler.chat_completion", new=mock_chat):
        result = await _handle_generate_report(
            settings,
            {
                "document_id": 7,
                "transcript": "обсудили бюджет",
                "system_prompt": "Сделай протокол",
                "selected_sections": ["summary"],
                "template_options": {"lang": "ru"},
            },
        )

    assert result["ok"] is True
    assert result["content_markdown"] == "## Summary\n\nAll good."
    assert result["document_id"] == 7
    assert result["sections"] == {}
    assert result["provider"] == "routerai"
    assert result["model"] == "openai/gpt-4o-mini"
    mock_chat.assert_awaited_once()
    assert mock_chat.await_args is not None
    call_kwargs = mock_chat.await_args.kwargs
    assert "Сделай протокол" in call_kwargs["system_prompt"]
    assert "Selected sections" in call_kwargs["system_prompt"]
    assert call_kwargs["user_content"] == "обсудили бюджет"


@pytest.mark.asyncio
async def test_generate_report_transient() -> None:
    settings = Settings(routerai_api_key="sk-test")
    with (
        patch(
            "llm.handler.chat_completion",
            new=AsyncMock(side_effect=httpx.ConnectError("down")),
        ),
        pytest.raises(TransientBrokerError),
    ):
        await _handle_generate_report(
            settings,
            {"transcript": "x", "system_prompt": "y"},
        )


@pytest.mark.asyncio
async def test_handler_ping_and_unknown() -> None:
    topology = MagicMock()
    settings = Settings(routerai_api_key="sk-test", service_name="llm")
    handler = make_handler(topology, settings)
    message = MagicMock()
    message.routing_key = "llm.ping"

    with patch("llm.handler.publish_action_done", new_callable=AsyncMock) as done:
        await handler(
            {"action": "ping", "correlation_id": "c1", "payload": {}},
            message,
        )
        done.assert_awaited_once()

    with patch(
        "llm.handler.publish_action_failed",
        new_callable=AsyncMock,
    ) as failed:
        await handler(
            {"action": "nope", "correlation_id": "c2", "payload": {}},
            message,
        )
        failed.assert_awaited_once()
        assert failed.await_args is not None
        assert failed.await_args.kwargs["payload"]["ok"] is False
