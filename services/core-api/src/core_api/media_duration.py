"""Probe media duration for plan metering (uploaded audio / video)."""

from __future__ import annotations

import contextlib
import io
import logging
import subprocess
import tempfile
from pathlib import Path

logger = logging.getLogger("core-api.media_duration")

# Fallback bitrate estimate (~128 kbps) when containers have no duration tag.
_ESTIMATE_BYTES_PER_SEC = 16_000


def probe_audio_duration_seconds(
    data: bytes,
    *,
    filename: str,
) -> int | None:
    """Return media duration in whole seconds, or None if unknown."""
    if not data:
        return None

    probed = _probe_mutagen(data, filename=filename)
    if probed is not None and probed > 0:
        return probed

    probed = _probe_ffprobe(data, filename=filename)
    if probed is not None and probed > 0:
        return probed

    return None


def estimate_duration_from_size(size_bytes: int) -> int:
    """Conservative duration estimate from byte size when tags are missing."""
    if size_bytes <= 0:
        return 1
    return max(1, size_bytes // _ESTIMATE_BYTES_PER_SEC)


def _probe_mutagen(data: bytes, *, filename: str) -> int | None:
    try:
        from mutagen import File as MutagenFile
    except ImportError:
        return None

    try:
        audio = MutagenFile(io.BytesIO(data), easy=True)
    except Exception:  # noqa: BLE001
        logger.debug("mutagen_probe_failed filename=%s", filename, exc_info=True)
        return None

    if audio is None:
        return None
    info = getattr(audio, "info", None)
    length = getattr(info, "length", None)
    if length is None:
        return None
    try:
        seconds = int(round(float(length)))
    except (TypeError, ValueError):
        return None
    return seconds if seconds > 0 else None


def _probe_ffprobe(data: bytes, *, filename: str) -> int | None:
    suffix = Path(filename).suffix or ".bin"
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as handle:
            handle.write(data)
            path = handle.name
    except OSError:
        return None

    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                path,
            ],
            check=False,
            capture_output=True,
            text=True,
            timeout=20,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired, OSError):
        return None
    finally:
        with contextlib.suppress(OSError):
            Path(path).unlink(missing_ok=True)

    if result.returncode != 0:
        return None
    raw = (result.stdout or "").strip()
    if not raw:
        return None
    try:
        seconds = int(round(float(raw)))
    except ValueError:
        return None
    return seconds if seconds > 0 else None
