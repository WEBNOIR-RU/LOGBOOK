"""RabbitMQ command handlers for notifications delivery."""

from __future__ import annotations

import logging
from typing import Any

from aio_pika.abc import AbstractIncomingMessage
from logbook_common.messaging import BrokerTopology
from logbook_common.worker import (
    correlation_of,
    publish_action_done,
    publish_action_failed,
)

from notifications.links import (
    company_invite_accept_url,
    company_invite_decline_url,
    folder_invite_accept_url,
    folder_invite_decline_url,
)
from notifications.mailer import send_email
from notifications.settings import Settings
from notifications.templates import (
    render_announcement_email,
    render_company_invite_email,
    render_folder_invite_email,
    render_otp_email,
    render_plan_expiring_email,
    render_quota_limit_email,
)

logger = logging.getLogger("notifications.handler")


async def _deliver_invite_email(
    settings: Settings,
    payload: dict[str, Any],
) -> bool:
    """Send invite email when recipient address is present. Returns sent flag."""
    email = str(payload.get("email") or "").strip()
    if not email:
        logger.info("invite_email_skipped reason=no_email")
        return False

    kind = str(payload.get("kind") or "")
    notification_id = int(payload.get("notification_id") or 0)
    inviter_name = str(payload.get("inviter_name") or "Участник LOGBOOK")

    if kind == "folder_invite":
        folder_id = int(payload.get("folder_id") or 0)
        folder_title = str(payload.get("folder_title") or "Папка")
        accept_url = str(
            payload.get("accept_url")
            or folder_invite_accept_url(
                settings.public_app_url,
                folder_id=folder_id,
                notification_id=notification_id,
            )
        )
        decline_url = str(
            payload.get("decline_url")
            or folder_invite_decline_url(
                settings.public_app_url,
                notification_id=notification_id,
            )
        )
        subject, text, html = render_folder_invite_email(
            inviter_name=inviter_name,
            folder_title=folder_title,
            accept_url=accept_url,
            decline_url=decline_url,
        )
    elif kind == "company_invite":
        company_name = str(payload.get("company_name") or "Компания")
        accept_url = str(
            payload.get("accept_url")
            or company_invite_accept_url(
                settings.public_app_url,
                notification_id=notification_id,
            )
        )
        decline_url = str(
            payload.get("decline_url")
            or company_invite_decline_url(
                settings.public_app_url,
                notification_id=notification_id,
            )
        )
        subject, text, html = render_company_invite_email(
            inviter_name=inviter_name,
            company_name=company_name,
            accept_url=accept_url,
            decline_url=decline_url,
        )
    elif kind == "quota_limit_hit":
        subject, text, html = render_quota_limit_email(
            title=str(payload.get("title") or "Лимит тарифа исчерпан"),
            body=str(payload.get("body") or ""),
            app_url=settings.public_app_url,
        )
    elif kind == "plan_expiring":
        subject, text, html = render_plan_expiring_email(
            title=str(payload.get("title") or "Подписка скоро закончится"),
            body=str(payload.get("body") or ""),
            app_url=settings.public_app_url,
        )
    elif kind == "announcement_broadcast":
        subject, text, html = render_announcement_email(
            title=str(payload.get("title") or "Объявление LOGBOOK"),
            body=str(payload.get("body") or ""),
            app_url=settings.public_app_url,
        )
    else:
        logger.info("invite_email_skipped reason=unsupported_kind kind=%s", kind)
        return False

    return await send_email(
        settings,
        to=email,
        subject=subject,
        text_body=text,
        html_body=html,
        login=settings.mail_login_notify,
        password=settings.mail_password_notify,
    )


async def _deliver_otp_email(
    settings: Settings,
    payload: dict[str, Any],
) -> bool:
    """Send registration / email-change OTP. Returns sent flag."""
    email = str(payload.get("email") or "").strip()
    code = str(payload.get("code") or "").strip()
    purpose = str(payload.get("purpose") or "registration")
    if not email or not code:
        logger.warning("otp_email_skipped reason=missing_email_or_code")
        return False

    expires_minutes = int(payload.get("expires_minutes") or 15)
    subject, text, html = render_otp_email(
        code=code,
        purpose=purpose,
        expires_minutes=expires_minutes,
    )
    return await send_email(
        settings,
        to=email,
        subject=subject,
        text_body=text,
        html_body=html,
        login=settings.mail_login_auth,
        password=settings.mail_password_auth,
    )


def make_handler(
    topology: BrokerTopology,
    settings: Settings,
) -> Any:
    """Build an async command handler bound to broker + settings."""

    async def handle(
        data: dict[str, Any],
        message: AbstractIncomingMessage,
    ) -> None:
        action = str(data.get("action", "unknown"))
        corr = correlation_of(data)
        payload = data.get("payload")
        if not isinstance(payload, dict):
            payload = {}

        logger.info(
            "command_received action=%s correlation_id=%s routing_key=%s",
            action,
            corr,
            message.routing_key,
        )

        if action == "ping":
            await publish_action_done(
                topology,
                service_name=settings.service_name,
                action=action,
                payload={"accepted": True, "echo": payload},
                correlation_id=corr,
            )
            return

        if action == "deliver":
            # Inbox row is already persisted by core-api (in_app).
            notification_id = payload.get("notification_id")
            user_id = payload.get("user_id")
            kind = payload.get("kind")
            logger.info(
                "notification_deliver notification_id=%s user_id=%s kind=%s",
                notification_id,
                user_id,
                kind,
            )
            channels: list[str] = ["in_app"]
            try:
                emailed = await _deliver_invite_email(settings, payload)
            except Exception:  # noqa: BLE001
                logger.exception(
                    "notification_email_failed notification_id=%s",
                    notification_id,
                )
                await publish_action_failed(
                    topology,
                    service_name=settings.service_name,
                    action=action,
                    payload={
                        "ok": False,
                        "notification_id": notification_id,
                        "error": "email_delivery_failed",
                        "delivered_channels": channels,
                    },
                    correlation_id=corr,
                )
                return

            if emailed:
                channels.append("email")
                logger.info(
                    "notification_email_sent notification_id=%s to=%s channels=%s",
                    notification_id,
                    payload.get("email"),
                    channels,
                )
            else:
                logger.warning(
                    "notification_email_not_sent notification_id=%s "
                    "reason=skipped_or_unconfigured",
                    notification_id,
                )

            await publish_action_done(
                topology,
                service_name=settings.service_name,
                action=action,
                payload={
                    "ok": True,
                    "notification_id": notification_id,
                    "delivered_channels": channels,
                },
                correlation_id=corr,
            )
            return

        if action == "send_otp":
            try:
                emailed = await _deliver_otp_email(settings, payload)
            except Exception:  # noqa: BLE001
                logger.exception(
                    "otp_email_failed email=%s",
                    payload.get("email"),
                )
                await publish_action_failed(
                    topology,
                    service_name=settings.service_name,
                    action=action,
                    payload={
                        "ok": False,
                        "error": "email_delivery_failed",
                    },
                    correlation_id=corr,
                )
                return

            channels = ["email"] if emailed else []
            if not emailed:
                logger.info(
                    "otp_email_not_sent smtp_configured=%s",
                    settings.smtp_configured,
                )
            await publish_action_done(
                topology,
                service_name=settings.service_name,
                action=action,
                payload={
                    "ok": True,
                    "delivered_channels": channels,
                    "smtp_configured": settings.smtp_configured,
                },
                correlation_id=corr,
            )
            return

        await publish_action_failed(
            topology,
            service_name=settings.service_name,
            action=action,
            payload={
                "ok": False,
                "error": f"unsupported action: {action}",
            },
            correlation_id=corr,
        )

    return handle
