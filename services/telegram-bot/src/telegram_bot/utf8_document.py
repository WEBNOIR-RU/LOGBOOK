"""Helpers for sending UTF-8 text attachments via Telegram."""

from __future__ import annotations

from io import BytesIO

from telegram import InputFile


def utf8_text_input_file(content: str, filename: str) -> InputFile:
    """Build a Telegram ``InputFile`` with UTF-8 encoding and BOM.

    Windows Notepad and some editors mis-detect UTF-8 without BOM as CP1251,
    which breaks Cyrillic markdown/transcript downloads.
    """
    payload = content.encode("utf-8-sig")
    return InputFile(BytesIO(payload), filename=filename)
