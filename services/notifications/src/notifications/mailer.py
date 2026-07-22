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
    from_addr: str,
) -> bool:
    """Send a multipart text/HTML email.

    Args:
        settings: Service settings with SMTP credentials.
        to: Recipient address.
        subject: Subject line.
        text_body: Plain-text fallback.
        html_body: HTML body.
        from_addr: From header (auth vs notify mailbox).

    Returns:
        True when the message was accepted by the SMTP server.
        False when SMTP is not configured (logged, not an error).

    Raises:
        aiosmtplib.SMTPException: On SMTP transport failures.
    """
    if not settings.smtp_configured:
        logger.warning(
            "smtp_skipped reason=not_configured to=%s subject=%s from=%s",
            to,
            subject,
            from_addr,
        )
        return False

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
        username=settings.smtp_user or None,
        password=settings.smtp_password or None,
        start_tls=settings.smtp_use_tls and not settings.smtp_use_ssl,
        use_tls=settings.smtp_use_ssl,
    )
    return True
