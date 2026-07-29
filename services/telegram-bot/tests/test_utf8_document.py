"""Tests for UTF-8 document attachments."""

from __future__ import annotations

from telegram_bot.utf8_document import utf8_text_input_file


def test_utf8_text_input_file_starts_with_bom() -> None:
    doc = utf8_text_input_file("Привет, мир", "report.md")
    raw = doc.input_file_content
    assert isinstance(raw, (bytes, bytearray))
    assert raw[:3] == b"\xef\xbb\xbf"
    assert raw.decode("utf-8-sig") == "Привет, мир"


def test_utf8_text_input_file_preserves_filename() -> None:
    doc = utf8_text_input_file("# Отчёт\n", "meeting_report.md")
    assert doc.filename == "meeting_report.md"
