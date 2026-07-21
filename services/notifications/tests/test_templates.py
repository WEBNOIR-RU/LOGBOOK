"""Unit tests for HTML email templates."""

from __future__ import annotations

from notifications.templates import (
    render_folder_invite_email,
    render_otp_email,
)


def test_otp_template_contains_code() -> None:
    subject, text, html = render_otp_email(code="654321", purpose="registration")
    assert "LOGBOOK" in subject
    assert "654321" in text
    assert "654321" in html
    assert "Cousine" in html


def test_folder_invite_buttons() -> None:
    subject, text, html = render_folder_invite_email(
        inviter_name="Иван",
        folder_title="Общая",
        accept_url="https://app/folder/1?invite=2&action=accept",
        decline_url="https://app/?invite=2&action=decline",
    )
    assert "Общая" in subject
    assert "Принять" in html
    assert "Отклонить" in html
    assert "action=accept" in html
    assert "action=decline" in text
