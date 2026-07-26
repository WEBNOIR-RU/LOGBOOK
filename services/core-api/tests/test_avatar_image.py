"""Unit tests for avatar image processing and storage keys."""

from __future__ import annotations

from io import BytesIO

import pytest
from PIL import Image

from core_api.avatar_image import (
    AVATAR_MAX_UPLOAD_BYTES,
    AVATAR_OUTPUT_SIZE,
    AvatarImageError,
    process_avatar_image,
)
from core_api.media import build_avatar_key, avatar_url_for_user


def _jpeg_bytes(*, width: int = 800, height: int = 600, color: str = "red") -> bytes:
    buf = BytesIO()
    Image.new("RGB", (width, height), color=color).save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def _png_bytes(*, width: int = 400, height: int = 400) -> bytes:
    buf = BytesIO()
    Image.new("RGBA", (width, height), color=(0, 128, 255, 255)).save(buf, format="PNG")
    return buf.getvalue()


def test_build_avatar_key() -> None:
    assert build_avatar_key(42) == "avatars/42/avatar.webp"


def test_avatar_url_for_user() -> None:
    assert avatar_url_for_user(7) == "/api/v1/users/7/avatar"
    assert avatar_url_for_user(7, version="abcdef0123456789") == (
        "/api/v1/users/7/avatar?v=abcdef012345"
    )


def test_process_avatar_outputs_256_webp() -> None:
    raw = _jpeg_bytes(width=900, height=500)
    result = process_avatar_image(raw)
    assert result.content_type == "image/webp"
    assert len(result.data) < len(raw)
    img = Image.open(BytesIO(result.data))
    assert img.format == "WEBP"
    assert img.size == (AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE)


def test_process_avatar_accepts_png() -> None:
    result = process_avatar_image(_png_bytes())
    img = Image.open(BytesIO(result.data))
    assert img.size == (AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE)
    assert img.mode in {"RGB", "RGBA"}


def test_process_avatar_rejects_non_image() -> None:
    with pytest.raises(AvatarImageError, match="invalid"):
        process_avatar_image(b"not-an-image")


def test_process_avatar_rejects_oversized() -> None:
    huge = b"x" * (AVATAR_MAX_UPLOAD_BYTES + 1)
    with pytest.raises(AvatarImageError, match="too large"):
        process_avatar_image(huge)


def test_process_avatar_rejects_disallowed_format() -> None:
    buf = BytesIO()
    Image.new("RGB", (64, 64), color="yellow").save(buf, format="BMP")
    with pytest.raises(AvatarImageError, match="invalid"):
        process_avatar_image(buf.getvalue())
