"""Health and handler tests for transcription."""

from __future__ import annotations

import base64
from collections.abc import Iterator
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from transcription.handler import _handle_transcribe, make_handler
from transcription.main import app
from transcription.settings import Settings


@pytest.fixture
def client() -> Iterator[TestClient]:
    """HTTP client with broker supervisor mocked (no live RabbitMQ)."""
    supervisor = MagicMock()
    supervisor.connected = True
    supervisor.topology = MagicMock()
    with (
        patch(
            "transcription.main.boot_worker",
            new=AsyncMock(return_value=supervisor),
        ),
        patch(
            "transcription.main.shutdown_worker",
            new=AsyncMock(),
        ),
        TestClient(app) as test_client,
    ):
        yield test_client


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "transcription"
    assert body["provider"] == "routerai"
    assert "routerai_configured" in body


def test_metrics(client: TestClient) -> None:
    response = client.get("/metrics")
    assert response.status_code == 200
    assert "transcribe_requests_total" in response.text


@pytest.mark.asyncio
async def test_transcribe_missing_key() -> None:
    settings = Settings(routerai_api_key="")
    result = await _handle_transcribe(
        settings,
        {"audio_base64": base64.b64encode(b"x").decode(), "filename": "a.wav"},
    )
    assert result["ok"] is False
    assert "ROUTERAI_API_KEY" in result["error"]


@pytest.mark.asyncio
async def test_transcribe_missing_audio() -> None:
    settings = Settings(routerai_api_key="sk-test")
    result = await _handle_transcribe(settings, {"filename": "a.wav"})
    assert result["ok"] is False
    assert "storage_key or audio_base64" in result["error"]


@pytest.mark.asyncio
async def test_transcribe_from_storage_key(tmp_path: Any) -> None:
    settings = Settings(routerai_api_key="sk-test", media_root=str(tmp_path))
    audio_path = tmp_path / "documents" / "1" / "clip.wav"
    audio_path.parent.mkdir(parents=True)
    audio_path.write_bytes(b"fake-audio")
    mock_asr = AsyncMock(
        return_value=([{"text": "из файла", "language": "ru"}], 0.2),
    )
    with patch("transcription.handler.transcribe_via_routerai", new=mock_asr):
        result = await _handle_transcribe(
            settings,
            {
                "filename": "clip.wav",
                "storage_key": "documents/1/clip.wav",
                "document_id": 7,
            },
        )
    assert result["ok"] is True
    assert result["text"] == "из файла"
    assert result["document_id"] == 7
    mock_asr.assert_awaited_once()


@pytest.mark.asyncio
async def test_transcribe_success() -> None:
    settings = Settings(routerai_api_key="sk-test")
    audio_b64 = base64.b64encode(b"fake-audio").decode()
    mock_asr = AsyncMock(
        return_value=([{"text": "привет мир", "language": "ru"}], 0.5),
    )
    with patch("transcription.handler.transcribe_via_routerai", new=mock_asr):
        result = await _handle_transcribe(
            settings,
            {
                "filename": "test.m4a",
                "audio_base64": audio_b64,
                "document_id": 42,
            },
        )

    assert result["ok"] is True
    assert result["text"] == "привет мир"
    assert result["language"] == "ru"
    assert result["document_id"] == 42
    assert result["provider"] == "routerai"
    assert result["chunks"] == 1
    mock_asr.assert_awaited_once()


@pytest.mark.asyncio
async def test_transcribe_transient_on_timeout() -> None:
    from logbook_common.messaging import TransientBrokerError

    settings = Settings(routerai_api_key="sk-test")
    audio_b64 = base64.b64encode(b"fake-audio").decode()
    with (
        patch(
            "transcription.handler.transcribe_via_routerai",
            new=AsyncMock(side_effect=httpx_request_error()),
        ),
        pytest.raises(TransientBrokerError),
    ):
        await _handle_transcribe(
            settings,
            {"filename": "t.wav", "audio_base64": audio_b64},
        )


def httpx_request_error() -> Exception:
    import httpx

    return httpx.ConnectError("boom")


@pytest.mark.asyncio
async def test_handler_ping_and_unknown() -> None:
    topology = MagicMock()
    settings = Settings(routerai_api_key="sk-test", service_name="transcription")
    handler = make_handler(topology, settings)
    message = MagicMock()
    message.routing_key = "transcription.ping"

    with patch(
        "transcription.handler.publish_action_done",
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
        assert done.await_args is not None
        kwargs = done.await_args.kwargs
        assert kwargs["action"] == "ping"
        assert kwargs["payload"]["accepted"] is True

    with patch(
        "transcription.handler.publish_action_failed",
        new_callable=AsyncMock,
    ) as failed:
        await handler(
            {"action": "nope", "correlation_id": "c2", "payload": {}},
            message,
        )
        failed.assert_awaited_once()
        assert failed.await_args is not None
        assert failed.await_args.kwargs["payload"]["ok"] is False
