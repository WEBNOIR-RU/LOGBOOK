"""RouterAI Whisper transcription client."""

from __future__ import annotations

import asyncio
import base64
import logging
import time
from typing import Any

import httpx

from transcription.settings import Settings

logger = logging.getLogger("transcription.routerai")

_RETRY_COUNT = 3
_RETRY_DELAY = 2


async def _transcribe_chunk(
    client: httpx.AsyncClient,
    settings: Settings,
    data: bytes,
    ext: str,
) -> dict[str, Any]:
    """Send one audio chunk to RouterAI with retries."""
    b64 = base64.b64encode(data).decode("utf-8")
    payload: dict[str, Any] = {
        "model": settings.routerai_model,
        "input_audio": {"data": b64, "format": ext},
        "temperature": settings.temperature,
    }

    last_error: Exception | None = None
    for attempt in range(_RETRY_COUNT):
        try:
            response = await client.post(
                f"{settings.routerai_base_url.rstrip('/')}/audio/transcriptions",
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
            return body
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == 429:
                logger.warning(
                    "rate limited, attempt %d/%d",
                    attempt + 1,
                    _RETRY_COUNT,
                )
            else:
                logger.error(
                    "http error %d: %s",
                    exc.response.status_code,
                    exc.response.text[:200],
                )
            last_error = exc
        except httpx.RequestError as exc:
            logger.warning(
                "request error (attempt %d/%d): %s",
                attempt + 1,
                _RETRY_COUNT,
                exc,
            )
            last_error = exc

        if attempt < _RETRY_COUNT - 1:
            await asyncio.sleep(_RETRY_DELAY * (attempt + 1))

    assert last_error is not None
    raise last_error


async def transcribe_via_routerai(
    settings: Settings,
    chunks: list[bytes],
    actual_ext: str,
) -> tuple[list[dict[str, Any]], float]:
    """Sequentially transcribe chunks through RouterAI."""
    started = time.monotonic()
    results: list[dict[str, Any]] = []

    async with httpx.AsyncClient(timeout=300) as client:
        for index, chunk in enumerate(chunks):
            if index > 0:
                logger.info("pause before chunk %d/%d", index + 1, len(chunks))
                await asyncio.sleep(1)

            logger.info("sending chunk %d/%d", index + 1, len(chunks))
            result = await _transcribe_chunk(client, settings, chunk, actual_ext)
            results.append(result)
            logger.info(
                "chunk %d/%d done len=%d",
                index + 1,
                len(chunks),
                len(str(result.get("text", ""))),
            )

    elapsed = round(time.monotonic() - started, 3)
    return results, elapsed
