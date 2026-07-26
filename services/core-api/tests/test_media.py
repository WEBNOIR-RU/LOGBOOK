"""Tests for local media path helpers."""

from __future__ import annotations

from pathlib import Path

import pytest

from core_api.media import (
    avatar_url_for_user,
    build_avatar_key,
    build_storage_key,
    media_path,
    sanitize_filename,
)


def test_sanitize_filename() -> None:
    assert sanitize_filename("../../etc/passwd") == "passwd"
    assert sanitize_filename("meeting (1).m4a") == "meeting_1_.m4a"


def test_build_storage_key_contains_document_id() -> None:
    key = build_storage_key(document_id=42, filename="a.wav")
    assert key.startswith("documents/42/")
    assert key.endswith("_a.wav")


def test_build_avatar_key_stable() -> None:
    assert build_avatar_key(9) == "avatars/9/avatar.webp"
    assert avatar_url_for_user(9) == "/api/v1/users/9/avatar"
    assert avatar_url_for_user(9, version="deadbeefcafebabe") == (
        "/api/v1/users/9/avatar?v=deadbeefcafe"
    )


def test_media_path_rejects_traversal(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="invalid storage_key"):
        media_path(str(tmp_path), "../outside.bin")


def test_media_path_ok(tmp_path: Path) -> None:
    path = media_path(str(tmp_path), "documents/1/file.wav")
    assert path == (tmp_path / "documents" / "1" / "file.wav").resolve()
