"""Tests for notifications worker deliver / OTP email handlers."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest

from notifications.handler import make_handler
from notifications.settings import Settings


@pytest.mark.asyncio
async def test_deliver_publishes_done_in_app_only() -> None:
    topology = MagicMock()
    settings = Settings(service_name="notifications", smtp_host="")
    handle = make_handler(topology, settings)

    with pytest.MonkeyPatch.context() as mp:
        done = AsyncMock()
        mp.setattr("notifications.handler.publish_action_done", done)
        mp.setattr("notifications.handler.publish_action_failed", AsyncMock())
        message = SimpleNamespace(routing_key="notifications.deliver")
        await handle(
            {
                "action": "deliver",
                "correlation_id": "c1",
                "payload": {
                    "notification_id": 1,
                    "user_id": 2,
                    "kind": "folder_invite",
                },
            },
            message,  # type: ignore[arg-type]
        )
        assert done.await_count == 1
        kwargs: dict[str, Any] = done.await_args.kwargs
        assert kwargs["action"] == "deliver"
        assert kwargs["payload"]["ok"] is True
        assert kwargs["payload"]["delivered_channels"] == ["in_app"]


@pytest.mark.asyncio
async def test_deliver_folder_invite_sends_email() -> None:
    topology = MagicMock()
    settings = Settings(
        service_name="notifications",
        smtp_host="mail.example.com",
        smtp_port=465,
        public_app_url="https://app.example",
        mail_login_notify="notify@example.com",
        mail_password_notify="notify-secret",
    )
    handle = make_handler(topology, settings)

    with pytest.MonkeyPatch.context() as mp:
        done = AsyncMock()
        send = AsyncMock(return_value=True)
        mp.setattr("notifications.handler.publish_action_done", done)
        mp.setattr("notifications.handler.publish_action_failed", AsyncMock())
        mp.setattr("notifications.handler.send_email", send)
        message = SimpleNamespace(routing_key="notifications.deliver")
        await handle(
            {
                "action": "deliver",
                "correlation_id": "c2",
                "payload": {
                    "notification_id": 9,
                    "user_id": 3,
                    "kind": "folder_invite",
                    "email": "invitee@example.com",
                    "folder_id": 42,
                    "folder_title": "Протоколы",
                    "inviter_name": "Анна",
                },
            },
            message,  # type: ignore[arg-type]
        )
        assert send.await_count == 1
        send_kwargs = send.await_args.kwargs
        assert send_kwargs["to"] == "invitee@example.com"
        assert send_kwargs["login"] == "notify@example.com"
        assert send_kwargs["password"] == "notify-secret"
        assert "Принять" in send_kwargs["html_body"]
        assert "folder/42" in send_kwargs["html_body"]
        channels = done.await_args.kwargs["payload"]["delivered_channels"]
        assert channels == ["in_app", "email"]


@pytest.mark.asyncio
async def test_send_otp_email() -> None:
    topology = MagicMock()
    settings = Settings(
        service_name="notifications",
        smtp_host="mail.example.com",
        mail_login_auth="noreply@example.com",
        mail_password_auth="auth-secret",
        mail_login_notify="notify@example.com",
        mail_password_notify="notify-secret",
    )
    handle = make_handler(topology, settings)

    with pytest.MonkeyPatch.context() as mp:
        done = AsyncMock()
        send = AsyncMock(return_value=True)
        mp.setattr("notifications.handler.publish_action_done", done)
        mp.setattr("notifications.handler.publish_action_failed", AsyncMock())
        mp.setattr("notifications.handler.send_email", send)
        message = SimpleNamespace(routing_key="notifications.send_otp")
        await handle(
            {
                "action": "send_otp",
                "payload": {
                    "email": "new@example.com",
                    "code": "123456",
                    "purpose": "registration",
                },
            },
            message,  # type: ignore[arg-type]
        )
        assert send.await_count == 1
        assert send.await_args.kwargs["login"] == "noreply@example.com"
        assert send.await_args.kwargs["password"] == "auth-secret"
        assert "123456" in send.await_args.kwargs["html_body"]
        assert done.await_args.kwargs["payload"]["delivered_channels"] == ["email"]


@pytest.mark.asyncio
async def test_unknown_action_fails() -> None:
    topology = MagicMock()
    settings = Settings(service_name="notifications")
    handle = make_handler(topology, settings)

    with pytest.MonkeyPatch.context() as mp:
        failed = AsyncMock()
        mp.setattr("notifications.handler.publish_action_done", AsyncMock())
        mp.setattr("notifications.handler.publish_action_failed", failed)
        message = SimpleNamespace(routing_key="notifications.weird")
        await handle(
            {"action": "weird", "payload": {}},
            message,  # type: ignore[arg-type]
        )
        assert failed.await_count == 1


def test_from_header_wraps_login() -> None:
    assert Settings.from_header("a@b.c") == "LOGBOOK <a@b.c>"
    assert Settings.from_header("Name <a@b.c>") == "Name <a@b.c>"
