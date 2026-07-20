"""RouterAI chat completions client."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from llm.settings import Settings

logger = logging.getLogger("llm.routerai")


async def chat_completion(
    settings: Settings,
    *,
    system_prompt: str,
    user_content: str,
) -> str:
    """Call RouterAI OpenAI-compatible chat/completions and return assistant text."""
    payload: dict[str, Any] = {
        "model": settings.routerai_llm_model,
        "temperature": settings.temperature,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
    }

    async with httpx.AsyncClient(timeout=300) as client:
        response = await client.post(
            f"{settings.routerai_base_url.rstrip('/')}/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.routerai_api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        response.raise_for_status()
        body = response.json()

    if not isinstance(body, dict):
        msg = "RouterAI returned non-object JSON"
        raise TypeError(msg)

    choices = body.get("choices")
    if not isinstance(choices, list) or not choices:
        msg = "RouterAI response has no choices"
        raise ValueError(msg)

    message = choices[0].get("message") if isinstance(choices[0], dict) else None
    if not isinstance(message, dict):
        msg = "RouterAI choice has no message"
        raise ValueError(msg)

    content = message.get("content")
    if not isinstance(content, str):
        msg = "RouterAI message content is not a string"
        raise TypeError(msg)

    logger.info(
        "chat_completion done model=%s len=%d",
        settings.routerai_llm_model,
        len(content),
    )
    return content
