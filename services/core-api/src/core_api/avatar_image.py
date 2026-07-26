"""Validate and compress user avatar images to a fixed WebP size."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

AVATAR_OUTPUT_SIZE = 256
AVATAR_WEBP_QUALITY = 80
AVATAR_MAX_UPLOAD_BYTES = 5 * 1024 * 1024
AVATAR_MAX_SOURCE_PIXELS = 4096 * 4096
_ALLOWED_FORMATS = frozenset({"JPEG", "PNG", "WEBP", "GIF"})
_ALLOWED_MODES = frozenset({"RGB", "RGBA", "L", "P", "LA", "CMYK"})

# Tighter than Pillow's default (~178M) for avatar uploads.
Image.MAX_IMAGE_PIXELS = AVATAR_MAX_SOURCE_PIXELS


class AvatarImageError(ValueError):
    """Raised when avatar bytes cannot be processed."""


@dataclass(frozen=True, slots=True)
class ProcessedAvatar:
    """Compressed avatar payload ready for disk storage."""

    data: bytes
    content_type: str = "image/webp"


def process_avatar_image(data: bytes) -> ProcessedAvatar:
    """Validate image bytes and return a 256×256 WebP (quality 80).

    Args:
        data: Raw uploaded image bytes (JPEG/PNG/WebP/GIF).

    Returns:
        ProcessedAvatar with WebP payload.

    Raises:
        AvatarImageError: If the payload is too large or not a valid image.
    """
    if len(data) > AVATAR_MAX_UPLOAD_BYTES:
        msg = "image too large"
        raise AvatarImageError(msg)
    if not data:
        msg = "invalid image"
        raise AvatarImageError(msg)

    try:
        with Image.open(BytesIO(data)) as opened:
            if opened.format not in _ALLOWED_FORMATS:
                msg = "invalid image"
                raise AvatarImageError(msg)
            width, height = opened.size
            if width <= 0 or height <= 0 or width * height > AVATAR_MAX_SOURCE_PIXELS:
                msg = "invalid image"
                raise AvatarImageError(msg)
            oriented: Image.Image = ImageOps.exif_transpose(opened) or opened
            if oriented.mode not in _ALLOWED_MODES:
                msg = "invalid image"
                raise AvatarImageError(msg)
            if oriented.mode in {"RGBA", "LA", "P"}:
                rgba = oriented.convert("RGBA")
                background = Image.new("RGB", rgba.size, (255, 255, 255))
                alpha = rgba.getchannel("A") if "A" in rgba.getbands() else None
                if alpha is not None:
                    background.paste(rgba, mask=alpha)
                else:
                    background.paste(rgba.convert("RGB"))
                rgb = background
            else:
                rgb = oriented.convert("RGB")
            fitted = ImageOps.fit(
                rgb,
                (AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE),
                method=Image.Resampling.LANCZOS,
            )
            out = BytesIO()
            fitted.save(
                out,
                format="WEBP",
                quality=AVATAR_WEBP_QUALITY,
                method=4,
            )
            return ProcessedAvatar(data=out.getvalue())
    except AvatarImageError:
        raise
    except Image.DecompressionBombError as exc:
        msg = "invalid image"
        raise AvatarImageError(msg) from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        msg = "invalid image"
        raise AvatarImageError(msg) from exc
