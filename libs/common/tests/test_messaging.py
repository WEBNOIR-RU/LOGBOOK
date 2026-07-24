"""Unit tests for messaging helpers (no live broker)."""

from logbook_common.messaging import (
    PLATFORM_EVENTS_QUEUE,
    SERVICE_QUEUES,
    build_envelope,
    dead_letter_queue_name,
    retry_count_of,
    with_broker_query_params,
)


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


def test_dead_letter_queue_names() -> None:
    assert dead_letter_queue_name("transcription.commands") == (
        "transcription.commands.dlq"
    )
    assert dead_letter_queue_name("platform.events") == "platform.events.dlq"


def test_retry_count_of() -> None:
    assert retry_count_of(None) == 0
    assert retry_count_of({}) == 0
    assert retry_count_of({"x-retry-count": 2}) == 2
    assert retry_count_of({"x-retry-count": "3"}) == 3


def test_with_broker_query_params_adds_heartbeat() -> None:
    url = with_broker_query_params("amqp://u:p@rabbitmq:5672/")
    assert "heartbeat=30" in url


def test_platform_events_queue_name() -> None:
    assert PLATFORM_EVENTS_QUEUE == "platform.events"


def test_telegram_bot_events_queue_name() -> None:
    from logbook_common.messaging import TELEGRAM_BOT_EVENTS_QUEUE

    assert TELEGRAM_BOT_EVENTS_QUEUE == "telegram_bot.events"


def test_start_events_consumer_exported() -> None:
    from logbook_common.messaging import start_events_consumer

    assert callable(start_events_consumer)
