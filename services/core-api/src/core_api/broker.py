"""RabbitMQ / outbox helpers for core-api domain commands."""

from __future__ import annotations

from typing import Any

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from core_api.outbox import queue_command


def broker_from_request(request: Request) -> Any:
    """Return live broker topology from app state, if connected."""
    return getattr(request.app.state, "broker", None)


async def enqueue_notification_deliver(
    db: AsyncSession,
    *,
    notification_id: int,
    user_id: int,
    kind: str,
    payload: dict[str, Any] | None = None,
) -> None:
    """Queue ``notifications.deliver`` in the same DB transaction (outbox)."""
    body: dict[str, Any] = {
        "notification_id": notification_id,
        "user_id": user_id,
        "kind": kind,
    }
    if payload:
        body.update(payload)

    await queue_command(
        db,
        routing_key="notifications.deliver",
        action="deliver",
        payload=body,
    )


async def enqueue_send_otp(
    db: AsyncSession,
    *,
    email: str,
    code: str,
    purpose: str,
    expires_minutes: int = 15,
) -> None:
    """Queue ``notifications.send_otp`` for registration / email-change mail."""
    await queue_command(
        db,
        routing_key="notifications.send_otp",
        action="send_otp",
        payload={
            "email": email,
            "code": code,
            "purpose": purpose,
            "expires_minutes": expires_minutes,
        },
    )


async def enqueue_transcribe(
    db: AsyncSession,
    *,
    document_id: int,
    filename: str,
    storage_key: str,
) -> None:
    """Queue ASR command for a stored document asset."""
    await queue_command(
        db,
        routing_key="transcription.transcribe",
        action="transcribe",
        payload={
            "document_id": document_id,
            "filename": filename,
            "storage_key": storage_key,
        },
    )


async def enqueue_generate_report(
    db: AsyncSession,
    *,
    document_id: int,
    transcript: str,
    system_prompt: str,
    selected_sections: list[Any] | None = None,
    template_options: dict[str, Any] | None = None,
) -> None:
    """Queue LLM report generation command."""
    await queue_command(
        db,
        routing_key="llm.generate_report",
        action="generate_report",
        payload={
            "document_id": document_id,
            "transcript": transcript,
            "system_prompt": system_prompt,
            "selected_sections": selected_sections or [],
            "template_options": template_options or {},
        },
    )


async def enqueue_telegram_send_message(
    db: AsyncSession,
    *,
    chat_id: int,
    text: str,
) -> None:
    """Queue ``telegram-bot.send_message`` for a linked Telegram user."""
    await queue_command(
        db,
        routing_key="telegram-bot.send_message",
        action="send_message",
        payload={"chat_id": chat_id, "text": text},
    )
