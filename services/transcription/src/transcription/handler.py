"""RabbitMQ command handlers for transcription."""

from __future__ import annotations

import asyncio
import base64
import logging
import os
import time
from typing import Any

import httpx
from aio_pika.abc import AbstractIncomingMessage
from logbook_common.messaging import BrokerTopology, TransientBrokerError
from logbook_common.worker import (
    correlation_of,
    publish_action_done,
    publish_action_failed,
)

from transcription.audio import MAX_AUDIO_BYTES, split_audio
from transcription.metrics import record_request
from transcription.routerai import transcribe_via_routerai
from transcription.settings import Settings

logger = logging.getLogger("transcription.handler")

PROVIDER = "routerai"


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

        if action == "transcribe":
            result = await _handle_transcribe(settings, payload)
            await publish_action_done(
                topology,
                service_name=settings.service_name,
                action=action,
                payload=result,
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


async def _handle_transcribe(
    settings: Settings,
    payload: dict[str, Any],
) -> dict[str, Any]:
    """Run ASR on audio from storage_key or base64 payload."""
    document_id = payload.get("document_id")
    filename = str(payload.get("filename") or "audio.wav")
    audio_b64 = payload.get("audio_base64")
    storage_key = payload.get("storage_key")

    if not settings.routerai_api_key:
        return {
            "ok": False,
            "document_id": document_id,
            "error": "ROUTERAI_API_KEY is not set",
            "provider": PROVIDER,
        }

    contents: bytes | None = None
    if isinstance(storage_key, str) and storage_key.strip():
        try:
            contents = await _read_storage_key(settings.media_root, storage_key.strip())
        except FileNotFoundError:
            return {
                "ok": False,
                "document_id": document_id,
                "error": f"asset not found: {storage_key}",
                "provider": PROVIDER,
            }
        except ValueError as exc:
            return {
                "ok": False,
                "document_id": document_id,
                "error": str(exc),
                "provider": PROVIDER,
            }
    elif isinstance(audio_b64, str) and audio_b64:
        try:
            contents = base64.b64decode(audio_b64, validate=False)
        except Exception as exc:  # noqa: BLE001
            return {
                "ok": False,
                "document_id": document_id,
                "error": f"invalid audio_base64: {exc}",
                "provider": PROVIDER,
            }
    else:
        return {
            "ok": False,
            "document_id": document_id,
            "error": "storage_key or audio_base64 is required",
            "provider": PROVIDER,
        }

    file_size = len(contents)
    if file_size == 0:
        return {
            "ok": False,
            "document_id": document_id,
            "error": "empty audio",
            "provider": PROVIDER,
        }

    if file_size > MAX_AUDIO_BYTES:
        return {
            "ok": False,
            "document_id": document_id,
            "error": (
                f"audio exceeds {MAX_AUDIO_BYTES} bytes "
                "(use object storage in a later stage)"
            ),
            "provider": PROVIDER,
        }

    ext = os.path.splitext(filename)[1].lstrip(".") or "wav"
    request_started = time.monotonic()

    logger.info(
        "transcribe start file=%s size=%d document_id=%s storage_key=%s",
        filename,
        file_size,
        document_id,
        storage_key,
    )

    split_started = time.monotonic()
    chunks, actual_ext, duration_seconds = await asyncio.to_thread(
        split_audio,
        contents,
        ext,
    )
    split_sec = time.monotonic() - split_started

    try:
        results, transcribe_sec = await transcribe_via_routerai(
            settings,
            chunks,
            actual_ext,
        )
    except httpx.HTTPStatusError as exc:
        total_sec = time.monotonic() - request_started
        record_request(
            action="transcribe",
            provider=PROVIDER,
            status="error",
            file_size=file_size,
            chunks=len(chunks),
            split_sec=split_sec,
            transcribe_sec=total_sec - split_sec,
            total_sec=total_sec,
        )
        status = exc.response.status_code
        detail = f"RouterAI HTTP {status}: {exc.response.text[:300]}"
        if status == 429 or status >= 500:
            raise TransientBrokerError(detail) from exc
        return {
            "ok": False,
            "document_id": document_id,
            "error": detail,
            "provider": PROVIDER,
        }
    except httpx.RequestError as exc:
        total_sec = time.monotonic() - request_started
        record_request(
            action="transcribe",
            provider=PROVIDER,
            status="error",
            file_size=file_size,
            chunks=len(chunks),
            split_sec=split_sec,
            transcribe_sec=total_sec - split_sec,
            total_sec=total_sec,
        )
        raise TransientBrokerError(f"RouterAI request error: {exc}") from exc
    except TransientBrokerError:
        raise
    except Exception as exc:  # noqa: BLE001
        total_sec = time.monotonic() - request_started
        record_request(
            action="transcribe",
            provider=PROVIDER,
            status="error",
            file_size=file_size,
            chunks=len(chunks),
            split_sec=split_sec,
            transcribe_sec=total_sec - split_sec,
            total_sec=total_sec,
        )
        logger.exception("transcribe_failed")
        return {
            "ok": False,
            "document_id": document_id,
            "error": str(exc),
            "provider": PROVIDER,
        }

    detected_language = ""
    for result in results:
        lang = result.get("language")
        if lang:
            detected_language = str(lang)
            break

    text = " ".join(str(r.get("text", "")) for r in results if r).strip()
    total_sec = time.monotonic() - request_started
    record_request(
        action="transcribe",
        provider=PROVIDER,
        status="ok",
        file_size=file_size,
        chunks=len(chunks),
        split_sec=split_sec,
        transcribe_sec=transcribe_sec,
        total_sec=total_sec,
    )
    logger.info(
        "transcribe completed file=%s lang=%s len=%d elapsed=%.3fs chunks=%d",
        filename,
        detected_language,
        len(text),
        transcribe_sec,
        len(chunks),
    )
    return {
        "ok": True,
        "document_id": document_id,
        "text": text,
        "language": detected_language,
        "elapsed": transcribe_sec,
        "chunks": len(chunks),
        "duration_seconds": duration_seconds,
        "provider": PROVIDER,
    }


async def _read_storage_key(media_root: str, storage_key: str) -> bytes:
    """Read audio bytes from shared MEDIA_ROOT; reject path traversal."""
    from pathlib import Path

    root = Path(media_root).resolve()
    path = (root / storage_key).resolve()
    if not path.is_relative_to(root) or path == root:
        msg = f"invalid storage_key: {storage_key}"
        raise ValueError(msg)
    if not path.is_file():
        raise FileNotFoundError(storage_key)
    return await asyncio.to_thread(path.read_bytes)
