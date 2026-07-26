"""SMTP delivery for landing contact emails via platform mail settings."""

from __future__ import annotations

import os
import smtplib
import ssl
from email.message import EmailMessage

from server.email_renderer import BusinessRequestEmailData, render_html, render_plain


def _env(key: str, default: str = "") -> str:
    value = os.getenv(key)
    if value is None or not value.strip():
        return default
    return value.strip()


def _as_bool(value: str, default: bool) -> bool:
    if not value.strip():
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _inbox() -> str:
    """Notify the first admin address (same as platform ops)."""
    raw = _env("ADMIN_EMAILS", "info@log-book.tech")
    return raw.split(",")[0].strip() or "info@log-book.tech"


BUSINESS_INBOX = _inbox()
SMTP_HOST = _env("SMTP_HOST")
SMTP_PORT = int(_env("SMTP_PORT", "465"))
SMTP_USER = _env("MAIL_LOGIN_NOTIFY") or _env("MAIL_LOGIN_AUTH")
SMTP_PASSWORD = _env("MAIL_PASSWORD_NOTIFY") or _env("MAIL_PASSWORD_AUTH")
SMTP_FROM = SMTP_USER or BUSINESS_INBOX
SMTP_FROM_NAME = "Логбук — лендинг"
SMTP_USE_SSL = _as_bool(_env("SMTP_USE_SSL", "true"), default=True)
SMTP_USE_TLS = _as_bool(_env("SMTP_USE_TLS", "false"), default=False)


class SmtpNotConfiguredError(RuntimeError):
    """Raised when SMTP environment variables are missing."""


def smtp_configured() -> bool:
    """Return True when outbound SMTP is ready."""
    return bool(SMTP_HOST and SMTP_USER and SMTP_PASSWORD)


def send_business_request_email(data: BusinessRequestEmailData) -> None:
    """Send a multipart HTML notification to the admin inbox."""
    if not smtp_configured():
        raise SmtpNotConfiguredError("SMTP is not configured")

    mail = EmailMessage()
    mail["Subject"] = "Новая заявка · тариф «Для бизнеса» — Логбук"
    mail["From"] = f"{SMTP_FROM_NAME} <{SMTP_FROM}>"
    mail["To"] = BUSINESS_INBOX
    if data.email:
        mail["Reply-To"] = data.email

    plain = render_plain(data)
    html = render_html(data)
    mail.set_content(plain)
    mail.add_alternative(html, subtype="html")

    if SMTP_USE_SSL:
        context = ssl.create_default_context()
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=20, context=context) as smtp:
            smtp.login(SMTP_USER, SMTP_PASSWORD)
            smtp.send_message(mail)
        return

    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=20) as smtp:
        if SMTP_USE_TLS:
            smtp.starttls(context=ssl.create_default_context())
        smtp.login(SMTP_USER, SMTP_PASSWORD)
        smtp.send_message(mail)
