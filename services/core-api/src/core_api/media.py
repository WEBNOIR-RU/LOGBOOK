"""Local media storage for document assets (shared with ASR worker)."""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from uuid import uuid4

_SAFE_NAME = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(name: str) -> str:
    """Return a filesystem-safe basename."""
    base = Path(name).name.strip() or "audio.bin"
    cleaned = _SAFE_NAME.sub("_", base)
    return cleaned[:200] or "audio.bin"


def build_storage_key(*, document_id: int, filename: str) -> str:
    """Build a relative storage key under MEDIA_ROOT."""
    safe = sanitize_filename(filename)
    return f"documents/{document_id}/{uuid4().hex}_{safe}"


def build_avatar_key(user_id: int) -> str:
    """Build a stable relative storage key for a user avatar."""
    return f"avatars/{user_id}/avatar.webp"


def avatar_url_for_user(user_id: int, *, version: str | None = None) -> str:
    """Return the public API path used in ``users.avatar_url``.

    ``version`` is an optional cache-buster (e.g. content sha256 prefix).
    """
    base = f"/api/v1/users/{user_id}/avatar"
    if version:
        return f"{base}?v={version[:12]}"
    return base


def media_path(media_root: str, storage_key: str) -> Path:
    """Resolve absolute path; reject path traversal."""
    root = Path(media_root).resolve()
    path = (root / storage_key).resolve()
    if not path.is_relative_to(root) or path == root:
        msg = f"invalid storage_key: {storage_key}"
        raise ValueError(msg)
    return path


async def save_bytes(
    media_root: str,
    storage_key: str,
    data: bytes,
) -> tuple[Path, str]:
    """Write bytes to media storage. Returns (path, sha256 hex)."""
    import asyncio

    path = media_path(media_root, storage_key)

    def _write() -> str:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return hashlib.sha256(data).hexdigest()

    digest = await asyncio.to_thread(_write)
    return path, digest


async def read_bytes(media_root: str, storage_key: str) -> bytes:
    """Read asset bytes from media storage."""
    import asyncio

    path = media_path(media_root, storage_key)
    if not path.is_file():
        msg = f"asset not found: {storage_key}"
        raise FileNotFoundError(msg)
    return await asyncio.to_thread(path.read_bytes)


async def delete_bytes(media_root: str, storage_key: str) -> bool:
    """Delete a media file if it exists. Returns True when removed."""
    import asyncio

    path = media_path(media_root, storage_key)

    def _unlink() -> bool:
        if not path.is_file():
            return False
        path.unlink()
        return True

    return await asyncio.to_thread(_unlink)
