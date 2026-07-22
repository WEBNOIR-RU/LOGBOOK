"""Localisation strings for the Telegram bot."""

from __future__ import annotations

from typing import Any

_TEXTS: dict[str, dict[str, str]] = {
    "ru": {
        "not_logged": "Сначала `/login`",
        "profile": "**Профиль:**\n• Email: `{email}`",
        "docs_loading": "Загружаю...",
        "docs_empty": "Нет документов.",
        "menu_title": "**Меню LogBook бота**\n\n",
        "menu_auth": "**{email}**",
        "menu_guest": "Не авторизован",
        "menu_choose": "\n\nВыбери действие:",
        "start_auth": (
            "**Привет! Я бот LogBook.**\n\n"
            "Отправь голосовое, видео или аудио — я создам протокол встречи.\n\n"
            "Вошёл как **{email}**"
        ),
        "start_guest": (
            "**Привет! Я бот LogBook.**\n\n"
            "Отправь голосовое, видео или аудио — я создам протокол встречи.\n\n"
            "Используй `/login email пароль` чтобы войти"
        ),
        "help": (
            "**Помощь**\n"
            "`/login` — войти\n`/logout` — выйти\n`/me` — профиль\n"
            "`/docs` — документы\n`/menu` — меню\n`/lang` — язык\n\n"
            "1⃣ Войди: `/login email пароль`\n"
            "2⃣ Отправь голосовое\n3⃣ Получи протокол"
        ),
        "lang_prompt": "**Выбери язык / Choose language:**",
        "lang_ru": "Русский",
        "lang_en": "English",
        "lang_set": "Язык: Русский",
        "logged_out": "Вышел.",
        "login_format": "**Формат:** `/login email пароль`",
        "logging_in": "Вхожу...",
        "login_ok": "**Успешный вход!**\n{email}",
        "login_fail": "Ошибка входа. Проверь данные.",
        "login_fail_ws": (
            "Не смогла определить workspace.\n"
            "Укажи вручную: `/login email пароль НОМЕР`"
        ),
        "uploading": "Загружаю ({size} MB)...",
        "sent": (
            "**Отправлено!**\n{title}\n{dur}\n\n"
            "Транскрибация... пришлю результат."
        ),
        "ready": (
            "**{title}**\n\n**Транскрипт:**\n{transcript}\n\n"
            "**Отчёт:**\n{report}\n\n[Открыть в LogBook]({url})"
        ),
        "ready_long": (
            "**{title}**\n\n"
            "[Открыть в LogBook]({url})"
        ),
        "token_expired": (
            "**Токен истёк.**\nПерелогинься: `/login email пароль`"
        ),
        "btn_profile": "Профиль",
        "btn_logout": "Выйти",
        "btn_docs": "Документы",
        "btn_login": "Войти",
        "btn_lang": "Язык",
        "btn_help": "Помощь",
    },
    "en": {
        "not_logged": "Please `/login` first",
        "profile": "**Profile:**\n• Email: `{email}`",
        "docs_loading": "Loading...",
        "docs_empty": "No documents.",
        "menu_title": "**LogBook Bot Menu**\n\n",
        "menu_auth": "**{email}**",
        "menu_guest": "Not logged in",
        "menu_choose": "\n\nChoose an action:",
        "start_auth": (
            "**Hi! I'm LogBook Bot.**\n\n"
            "Send voice, video or audio — I'll create a meeting transcript.\n\n"
            "Logged in as **{email}**"
        ),
        "start_guest": (
            "**Hi! I'm LogBook Bot.**\n\n"
            "Send voice, video or audio — I'll create a meeting transcript.\n\n"
            "Use `/login email password` to sign in"
        ),
        "help": (
            "**Help**\n"
            "`/login` — sign in\n`/logout` — sign out\n`/me` — profile\n"
            "`/docs` — documents\n`/menu` — menu\n`/lang` — language\n\n"
            "1⃣ Login: `/login email password`\n"
            "2⃣ Send voice message\n3⃣ Get the transcript"
        ),
        "lang_prompt": "**Choose language:**",
        "lang_ru": "Русский",
        "lang_en": "English",
        "lang_set": "Language: English",
        "logged_out": "Logged out.",
        "login_format": "**Format:** `/login email password`",
        "logging_in": "Logging in...",
        "login_ok": "**Logged in!**\n{email}",
        "login_fail": "Login failed. Check credentials.",
        "login_fail_ws": (
            "Could not detect workspace.\n"
            "Specify manually: `/login email password NUMBER`"
        ),
        "uploading": "Uploading ({size} MB)...",
        "sent": (
            "**Uploaded!**\n{title}\n{dur}\n\n"
            "Transcribing... will notify you."
        ),
        "ready": (
            "**{title}**\n\n**Transcript:**\n{transcript}\n\n"
            "**Report:**\n{report}\n\n[Open in LogBook]({url})"
        ),
        "ready_long": (
            "**{title}**\n\n"
            "[Open in LogBook]({url})"
        ),
        "token_expired": (
            "**Token expired.**\nRe-login: `/login email password`"
        ),
        "btn_profile": "Profile",
        "btn_logout": "Logout",
        "btn_docs": "Documents",
        "btn_login": "Sign In",
        "btn_lang": "Language",
        "btn_help": "Help",
    },
}


def t(key: str, lang: str = "ru", **fmt: Any) -> str:
    """Get translated text with optional formatting."""
    text = _TEXTS.get(lang, _TEXTS["ru"]).get(key, key)
    if fmt:
        text = text.format(**fmt)
    return text


def lang_of(user: dict[str, Any] | None) -> str:
    """Extract language preference from user session."""
    return (user or {}).get("lang", "ru")
