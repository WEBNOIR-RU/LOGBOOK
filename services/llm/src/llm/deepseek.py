"""DeepSeek official chat completions client (OpenAI-compatible)."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from llm.settings import Settings

logger = logging.getLogger("llm.deepseek")


def _message_text(message: dict[str, Any]) -> str:
    """Extract assistant text; prefer ``content``, fall back to reasoning."""
    content = message.get("content")
    if isinstance(content, str) and content.strip():
        return content
    reasoning = message.get("reasoning_content")
    if isinstance(reasoning, str) and reasoning.strip():
        return reasoning
    if isinstance(content, str):
        return content
    msg = "DeepSeek message has no usable content"
    raise ValueError(msg)


async def chat_completion(
    settings: Settings,
    *,
    system_prompt: str,
    user_content: str,
    history: list[dict[str, str]] | None = None,
) -> str:
    """Call DeepSeek ``/chat/completions`` and return assistant text.

    Docs: https://api-docs.deepseek.com/

    Uses non-thinking mode (legacy ``deepseek-chat`` behaviour). After
    2026-07-24 only ``deepseek-v4-flash`` / ``deepseek-v4-pro`` are valid.
    """
    messages: list[dict[str, str]] = [
        {"role": "system", "content": system_prompt},
    ]
    if history:
        for item in history:
            role = item.get("role", "")
            text = item.get("content", "")
            if role in {"user", "assistant"} and text.strip():
                messages.append({"role": role, "content": text.strip()})
    messages.append({"role": "user", "content": user_content})

    payload: dict[str, Any] = {
        "model": settings.deepseek_model,
        "temperature": settings.temperature,
        "messages": messages,
        # V4 defaults to thinking-on; keep chat/reports snappy like deepseek-chat.
        "thinking": {"type": "disabled"},
    }

    async with httpx.AsyncClient(timeout=120) as client:
        response = await client.post(
            f"{settings.deepseek_base_url.rstrip('/')}/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.deepseek_api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        response.raise_for_status()
        body = response.json()

    if not isinstance(body, dict):
        msg = "DeepSeek returned non-object JSON"
        raise TypeError(msg)

    choices = body.get("choices")
    if not isinstance(choices, list) or not choices:
        msg = "DeepSeek response has no choices"
        raise ValueError(msg)

    message = choices[0].get("message") if isinstance(choices[0], dict) else None
    if not isinstance(message, dict):
        msg = "DeepSeek choice has no message"
        raise ValueError(msg)

    reply = _message_text(message)

    logger.info(
        "chat_completion done model=%s len=%d",
        settings.deepseek_model,
        len(reply),
    )
    return reply
