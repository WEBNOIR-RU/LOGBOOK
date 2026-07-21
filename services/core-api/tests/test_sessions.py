"""Unit tests for session helpers."""

from core_api.auth.sessions import format_device_label, session_id_from_payload


def test_session_id_from_payload_accepts_int_and_str() -> None:
    assert session_id_from_payload({"sid": 7}) == 7
    assert session_id_from_payload({"sid": "12"}) == 12
    assert session_id_from_payload({}) is None


def test_format_device_label_chrome_windows() -> None:
    label = format_device_label(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    )
    assert "Chrome" in label
    assert "Windows" in label


def test_format_device_label_unknown() -> None:
    assert format_device_label(None) == "Неизвестное устройство"
