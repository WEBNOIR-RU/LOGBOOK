"""Unit tests for registration OTP helpers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from core_api.auth.registration import (
    OTP_TTL,
    generate_otp_code,
    hash_otp_code,
    is_otp_expired,
    is_resend_allowed,
    otp_expires_at,
    verify_otp_code,
)

SECRET = "test-secret-for-otp"


def test_generate_otp_code_format() -> None:
    code = generate_otp_code()
    assert len(code) == 6
    assert code.isdigit()


def test_generate_otp_code_rejects_bad_length() -> None:
    with pytest.raises(ValueError, match="between 4 and 10"):
        generate_otp_code(length=2)


def test_otp_hash_roundtrip() -> None:
    code = "123456"
    digest = hash_otp_code(code, secret=SECRET)
    assert verify_otp_code(code, digest, secret=SECRET)
    assert not verify_otp_code("000000", digest, secret=SECRET)
    assert not verify_otp_code(code, digest, secret="other")


def test_otp_expires_in_fifteen_minutes() -> None:
    now = datetime(2026, 7, 20, 12, 0, tzinfo=UTC)
    expires = otp_expires_at(now=now)
    assert expires - now == OTP_TTL
    assert timedelta(minutes=15) == OTP_TTL
    assert not is_otp_expired(expires, now=now)
    assert is_otp_expired(expires, now=now + timedelta(minutes=15))


def test_resend_cooldown() -> None:
    sent = datetime(2026, 7, 20, 12, 0, tzinfo=UTC)
    assert not is_resend_allowed(sent, now=sent + timedelta(seconds=30))
    assert is_resend_allowed(sent, now=sent + timedelta(seconds=60))
