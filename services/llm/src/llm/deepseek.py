"""DeepSeek official chat completions client (OpenAI-compatible)."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from llm.settings import Settings

logger = logging.getLogger("llm.deepseek")


async def chat_completion(
    settings: Settings,
    *,
    system_prompt: str,
    user_content: str,
    history: list[dict[str, str]] | None = None,
) -> str:
    """Call DeepSeek ``/chat/completions`` and return assistant text.

    Docs: https://api-docs.deepseek.com/
    """
    messages: list[dict[str, str]] = [
        {"role": "system", "content": system_prompt},
    ]
    if history:
        for item in history:
            role = item.get("role", "")
            content = item.get("content", "")
            if role in {"user", "assistant"} and content.strip():
                messages.append({"role": role, "content": content.strip()})
    messages.append({"role": "user", "content": user_content})

    payload: dict[str, Any] = {
        "model": settings.deepseek_model,
        "temperature": settings.temperature,
        "messages": messages,
    }

    async with httpx.AsyncClient(timeout=300) as client:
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

    content = message.get("content")
    if not isinstance(content, str):
        msg = "DeepSeek message content is not a string"
        raise TypeError(msg)

    logger.info(
        "chat_completion done model=%s len=%d",
        settings.deepseek_model,
        len(content),
    )
    return content
