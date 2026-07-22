"""Async SMTP client for outbound LOGBOOK email."""

from __future__ import annotations

import logging
from email.message import EmailMessage

import aiosmtplib

from notifications.settings import Settings

logger = logging.getLogger("notifications.mailer")


async def send_email(
    settings: Settings,
    *,
    to: str,
    subject: str,
    text_body: str,
    html_body: str,
    login: str,
    password: str,
) -> bool:
    """Send a multipart text/HTML email.

    Args:
        settings: Service settings with SMTP host / TLS.
        to: Recipient address.
        subject: Subject line.
        text_body: Plain-text fallback.
        html_body: HTML body.
        login: SMTP mailbox login (also used as From).
        password: SMTP mailbox password.

    Returns:
        True when the message was accepted by the SMTP server.
        False when SMTP is not configured (logged, not an error).

    Raises:
        aiosmtplib.SMTPException: On SMTP transport failures.
    """
    if not settings.smtp_configured:
        logger.warning(
            "smtp_skipped reason=not_configured to=%s subject=%s login=%s",
            to,
            subject,
            login or "(empty)",
        )
        return False

    if not login.strip():
        logger.warning(
            "smtp_skipped reason=empty_login to=%s subject=%s",
            to,
            subject,
        )
        return False

    from_addr = Settings.from_header(login)
    message = EmailMessage()
    message["From"] = from_addr
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text_body)
    message.add_alternative(html_body, subtype="html")

    logger.info(
        "smtp_send to=%s from=%s subject=%s host=%s port=%s",
        to,
        from_addr,
        subject,
        settings.smtp_host,
        settings.smtp_port,
    )
    await aiosmtplib.send(
        message,
        hostname=settings.smtp_host,
        port=settings.smtp_port,
        username=login,
        password=password or None,
        start_tls=settings.smtp_use_tls and not settings.smtp_use_ssl,
        use_tls=settings.smtp_use_ssl,
    )
    return True
