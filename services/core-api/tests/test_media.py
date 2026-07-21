"""Tests for local media path helpers."""

from __future__ import annotations

from pathlib import Path

import pytest

from core_api.media import build_storage_key, media_path, sanitize_filename


def test_sanitize_filename() -> None:
    assert sanitize_filename("../../etc/passwd") == "passwd"
    assert sanitize_filename("meeting (1).m4a") == "meeting_1_.m4a"


def test_build_storage_key_contains_document_id() -> None:
    key = build_storage_key(document_id=42, filename="a.wav")
    assert key.startswith("documents/42/")
    assert key.endswith("_a.wav")


def test_media_path_rejects_traversal(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="invalid storage_key"):
        media_path(str(tmp_path), "../outside.bin")


def test_media_path_ok(tmp_path: Path) -> None:
    path = media_path(str(tmp_path), "documents/1/file.wav")
    assert path == (tmp_path / "documents" / "1" / "file.wav").resolve()
