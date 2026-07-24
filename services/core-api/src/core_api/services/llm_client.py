"""HTTP client for the llm worker sync complete API."""

from __future__ import annotations

import logging
from typing import Any

import httpx

from core_api.settings import Settings

logger = logging.getLogger("core_api.llm_client")


class LlmClientError(Exception):
    """Raised when the llm worker cannot complete a chat request."""

    def __init__(self, message: str, *, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


async def complete_chat(
    settings: Settings,
    *,
    system_prompt: str,
    user_content: str,
    history: list[dict[str, str]] | None = None,
) -> str:
    """Call llm service ``POST /v1/complete`` and return assistant text."""
    url = f"{settings.llm_service_url.rstrip('/')}/v1/complete"
    payload: dict[str, Any] = {
        "system_prompt": system_prompt,
        "user_content": user_content,
        "history": history or [],
    }
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(url, json=payload)
    except httpx.RequestError as exc:
        logger.exception("llm_complete_request_error")
        raise LlmClientError(f"LLM service unavailable: {exc}") from exc

    if response.status_code >= 400:
        detail = response.text[:300]
        try:
            body = response.json()
            if isinstance(body, dict) and isinstance(body.get("detail"), str):
                detail = body["detail"]
        except Exception:  # noqa: BLE001
            pass
        raise LlmClientError(detail, status_code=response.status_code)

    data = response.json()
    if not isinstance(data, dict):
        raise LlmClientError("LLM service returned invalid payload")
    content = data.get("content")
    if not isinstance(content, str):
        raise LlmClientError("LLM service returned invalid payload")
    return content
