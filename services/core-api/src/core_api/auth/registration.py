"""Registration OTP helpers (email verification before account creation)."""

from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
from datetime import UTC, datetime, timedelta

logger = logging.getLogger("core-api.registration")

OTP_LENGTH = 6
OTP_TTL = timedelta(minutes=15)
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN = timedelta(seconds=60)


def generate_otp_code(*, length: int = OTP_LENGTH) -> str:
    """Return a numeric OTP code of the given length.

    Args:
        length: Number of digits (default 6).

    Returns:
        Zero-padded digit string.
    """
    if length < 4 or length > 10:
        msg = "OTP length must be between 4 and 10"
        raise ValueError(msg)
    upper = 10**length
    return f"{secrets.randbelow(upper):0{length}d}"


def hash_otp_code(code: str, *, secret: str) -> str:
    """Hash an OTP with HMAC-SHA256 using the app secret as pepper.

    Args:
        code: Plaintext OTP.
        secret: Application secret (e.g. JWT secret).

    Returns:
        Hex digest of the HMAC.
    """
    return hmac.new(
        secret.encode("utf-8"),
        code.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_otp_code(code: str, code_hash: str, *, secret: str) -> bool:
    """Return True when ``code`` matches ``code_hash``.

    Args:
        code: Submitted plaintext OTP.
        code_hash: Stored HMAC digest.
        secret: Application secret used at hash time.

    Returns:
        Whether the code is valid.
    """
    candidate = hash_otp_code(code, secret=secret)
    return hmac.compare_digest(candidate, code_hash)


def otp_expires_at(*, now: datetime | None = None) -> datetime:
    """Return the expiry timestamp for a newly issued OTP (15 minutes)."""
    base = now if now is not None else datetime.now(UTC)
    if base.tzinfo is None:
        base = base.replace(tzinfo=UTC)
    return base + OTP_TTL


def is_otp_expired(expires_at: datetime, *, now: datetime | None = None) -> bool:
    """Return True when the challenge has expired."""
    current = now if now is not None else datetime.now(UTC)
    if current.tzinfo is None:
        current = current.replace(tzinfo=UTC)
    exp = (
        expires_at if expires_at.tzinfo is not None else expires_at.replace(tzinfo=UTC)
    )
    return current >= exp


def is_resend_allowed(
    last_sent_at: datetime,
    *,
    now: datetime | None = None,
    cooldown: timedelta = OTP_RESEND_COOLDOWN,
) -> bool:
    """Return True when a new OTP may be sent (cooldown elapsed)."""
    current = now if now is not None else datetime.now(UTC)
    if current.tzinfo is None:
        current = current.replace(tzinfo=UTC)
    sent = (
        last_sent_at
        if last_sent_at.tzinfo is not None
        else last_sent_at.replace(tzinfo=UTC)
    )
    return current >= sent + cooldown


def log_otp_delivery(*, email: str, code: str) -> None:
    """Log OTP for local/dev visibility (email is delivered via notifications)."""
    logger.info("registration_otp_issued email=%s code=%s", email, code)
