"""Unit tests for messaging helpers (no live broker)."""

from logbook_common.messaging import SERVICE_QUEUES, build_envelope


def test_build_envelope_defaults() -> None:
    envelope = build_envelope(action="ping", payload={"x": 1})
    assert envelope["action"] == "ping"
    assert envelope["payload"] == {"x": 1}
    assert envelope["source"] == "api-gateway"
    assert envelope["id"]
    assert envelope["correlation_id"]


def test_service_queues_cover_workers() -> None:
    assert set(SERVICE_QUEUES) == {
        "transcription",
        "llm",
        "notifications",
        "telegram-bot",
    }
