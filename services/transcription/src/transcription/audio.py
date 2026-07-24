"""Audio preparation for RouterAI Whisper (chunking / mono)."""

from __future__ import annotations

import contextlib
import logging
import os
import tempfile

logger = logging.getLogger("transcription.audio")

MAX_CHUNK_BYTES = 16 * 1024 * 1024  # 16 MB raw → ~21 MB base64
# Whole-file cap before chunking (aligned with core-api / nginx).
MAX_AUDIO_BYTES = 100 * 1024 * 1024


def probe_duration_seconds(data: bytes, ext: str) -> int | None:
    """Return audio duration in whole seconds via pydub, or None on failure."""
    if not data:
        return None
    from pydub import AudioSegment  # type: ignore[import-untyped]

    with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as handle:
        handle.write(data)
        input_path = handle.name

    try:
        audio = AudioSegment.from_file(
            input_path,
            format=ext if ext != "opus" else "ogg",
        )
    except Exception:  # noqa: BLE001
        logger.debug("pydub_duration_probe_failed ext=%s", ext, exc_info=True)
        return None
    finally:
        with contextlib.suppress(OSError):
            os.unlink(input_path)

    seconds = int(round(len(audio) / 1000.0))
    return seconds if seconds > 0 else None


def split_audio(data: bytes, ext: str) -> tuple[list[bytes], str, int | None]:
    """Split audio into RouterAI-sized chunks via pydub.

    For m4a — export chunks as mp3 (ffmpeg 7 compatibility).
    Returns (chunks, output_extension, duration_seconds).
    """
    if len(data) <= MAX_CHUNK_BYTES:
        return [data], ext, probe_duration_seconds(data, ext)

    from pydub import AudioSegment  # type: ignore[import-untyped]

    with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as handle:
        handle.write(data)
        input_path = handle.name

    try:
        audio = AudioSegment.from_file(
            input_path,
            format=ext if ext != "opus" else "ogg",
        )
    except Exception:  # noqa: BLE001
        os.unlink(input_path)
        logger.warning("pydub failed to read audio, returning as single chunk")
        return [data], ext, None

    if audio.channels > 1:
        audio = audio.set_channels(1)

    is_m4a = ext == "m4a"
    out_ext = "mp3" if is_m4a else ext
    out_fmt = "mp3" if is_m4a else (ext if ext != "opus" else "ogg")

    duration_ms = len(audio)
    duration_sec = duration_ms / 1000.0
    duration_seconds = int(round(duration_sec)) if duration_sec > 0 else None

    bytes_per_sec = len(data) / max(duration_sec, 1)
    chunk_sec = MAX_CHUNK_BYTES / bytes_per_sec * 0.9
    chunk_ms = int(chunk_sec * 1000)

    overlap_ms = 10_000
    chunk_ms = max(60_000, min(600_000, chunk_ms))

    chunks: list[bytes] = []
    step_ms = chunk_ms - overlap_ms
    if step_ms <= 0:
        step_ms = chunk_ms

    for start_ms in range(0, duration_ms, step_ms):
        end_ms = min(start_ms + chunk_ms, duration_ms)
        segment = audio[start_ms:end_ms]

        with tempfile.NamedTemporaryFile(suffix=f".{out_ext}", delete=False) as out:
            out_path = out.name

        try:
            if is_m4a or out_fmt == "mp3":
                segment.export(out_path, format="mp3", bitrate="64k")
            else:
                segment.export(
                    out_path,
                    format=out_fmt,
                    codec="libopus",
                    bitrate="32k",
                )
            with open(out_path, "rb") as out_file:
                chunks.append(out_file.read())
            os.unlink(out_path)
        except Exception:  # noqa: BLE001
            if os.path.exists(out_path):
                os.unlink(out_path)
            os.unlink(input_path)
            return [data], ext, duration_seconds

    os.unlink(input_path)
    logger.info(
        "split %d bytes into %d chunks (%.0fs + %ds overlap)",
        len(data),
        len(chunks),
        chunk_ms / 1000,
        overlap_ms / 1000,
    )
    return chunks or [data], out_ext, duration_seconds
