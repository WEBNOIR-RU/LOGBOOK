"""Localisation strings for the Telegram bot."""

from __future__ import annotations

from typing import Any

_TEXTS: dict[str, dict[str, str]] = {
    "ru": {
        "not_linked": (
            "Telegram не привязан к аккаунту LogBook.\n\n"
            "Открой приложение → Профиль → Привязанные аккаунты → Telegram."
        ),
        "profile": ("**Профиль LogBook**\n• Email: `{email}`\n• Telegram: `{handle}`"),
        "docs_loading": "Загружаю...",
        "docs_empty": "Нет документов.",
        "menu_title": "**Меню LogBook бота**\n\n",
        "menu_auth": "**{email}** · {handle}",
        "menu_guest": "Telegram не привязан",
        "menu_choose": "\n\nВыбери действие:",
        "start_auth": (
            "**Привет! Я бот LogBook.**\n\n"
            "Отправь голосовое, видео или аудио — я создам протокол встречи.\n\n"
            "Аккаунт: **{email}**\nTelegram: **{handle}**"
        ),
        "start_guest": (
            "**Привет! Я бот LogBook.**\n\n"
            "Чтобы пользоваться ботом, привяжи Telegram в приложении:\n"
            "Профиль → Привязанные аккаунты → Telegram.\n\n"
            "После привязки просто отправь голосовое сообщение."
        ),
        "link_ok": (
            "**Telegram привязан!**\n\n"
            "Аккаунт: **{email}**\n"
            "Telegram: **{handle}**\n\n"
            "Теперь отправь голосовое, видео или аудио."
        ),
        "link_fail": (
            "Не удалось привязать Telegram. Запроси новую ссылку в приложении."
        ),
        "link_taken": "Этот Telegram уже привязан к другому аккаунту LogBook.",
        "help": (
            "**Помощь**\n"
            "`/start` — статус привязки\n"
            "`/me` — профиль\n"
            "`/docs` — документы\n"
            "`/menu` — меню\n"
            "`/lang` — язык\n"
            "`/reset` — сбросить сессию бота\n\n"
            "1⃣ Привяжи Telegram в приложении LogBook\n"
            "2⃣ Отправь голосовое\n"
            "3⃣ Получи протокол"
        ),
        "lang_prompt": "**Выбери язык / Choose language:**",
        "lang_ru": "Русский",
        "lang_en": "English",
        "lang_set": "Язык: Русский",
        "session_reset": (
            "Сессия бота сброшена. При следующем сообщении проверю привязку снова."
        ),
        "uploading": "Загружаю ({size} MB)...",
        "sent": (
            "**Отправлено!**\n{title}\n{dur}\n\nТранскрибация... пришлю результат."
        ),
        "failed": (
            "**Не удалось обработать**\n{title}\n\n{detail}\n\n"
            "Попробуйте ещё раз или откройте документ в приложении."
        ),
        "ready": (
            "**{title}**\n\n**Транскрипт:**\n{transcript}\n\n"
            "**Отчёт:**\n{report}\n\n[Открыть в LogBook]({url})"
        ),
        "ready_long": ("**{title}**\n\n[Открыть в LogBook]({url})"),
        "ready_caption": "{title}\n{url}",
        "token_expired": (
            "**Сессия истекла.**\n"
            "Если Telegram всё ещё привязан — отправь сообщение снова."
        ),
        "limit_denied": (
            "**Не удалось загрузить.**\n{detail}\n\n"
            "Проверь тариф и лимиты в приложении LogBook."
        ),
        "btn_profile": "Профиль",
        "btn_reset": "Сброс сессии",
        "btn_docs": "Документы",
        "btn_app": "Открыть LogBook",
        "btn_lang": "Язык",
        "btn_help": "Помощь",
    },
    "en": {
        "not_linked": (
            "Telegram is not linked to a LogBook account.\n\n"
            "Open the app → Profile → Linked accounts → Telegram."
        ),
        "profile": ("**LogBook profile**\n• Email: `{email}`\n• Telegram: `{handle}`"),
        "docs_loading": "Loading...",
        "docs_empty": "No documents.",
        "menu_title": "**LogBook Bot Menu**\n\n",
        "menu_auth": "**{email}** · {handle}",
        "menu_guest": "Telegram not linked",
        "menu_choose": "\n\nChoose an action:",
        "start_auth": (
            "**Hi! I'm LogBook Bot.**\n\n"
            "Send voice, video or audio — I'll create a meeting transcript.\n\n"
            "Account: **{email}**\nTelegram: **{handle}**"
        ),
        "start_guest": (
            "**Hi! I'm LogBook Bot.**\n\n"
            "To use the bot, link Telegram in the app:\n"
            "Profile → Linked accounts → Telegram.\n\n"
            "After linking, just send a voice message."
        ),
        "link_ok": (
            "**Telegram linked!**\n\n"
            "Account: **{email}**\n"
            "Telegram: **{handle}**\n\n"
            "Now send voice, video or audio."
        ),
        "link_fail": "Could not link Telegram. Request a new link in the app.",
        "link_taken": "This Telegram is already linked to another LogBook account.",
        "help": (
            "**Help**\n"
            "`/start` — link status\n"
            "`/me` — profile\n"
            "`/docs` — documents\n"
            "`/menu` — menu\n"
            "`/lang` — language\n"
            "`/reset` — clear bot session\n\n"
            "1⃣ Link Telegram in the LogBook app\n"
            "2⃣ Send a voice message\n"
            "3⃣ Get the transcript"
        ),
        "lang_prompt": "**Choose language:**",
        "lang_ru": "Русский",
        "lang_en": "English",
        "lang_set": "Language: English",
        "session_reset": "Bot session cleared. Next message will re-check the link.",
        "uploading": "Uploading ({size} MB)...",
        "sent": ("**Uploaded!**\n{title}\n{dur}\n\nTranscribing... will notify you."),
        "failed": (
            "**Processing failed**\n{title}\n\n{detail}\n\n"
            "Try again or open the document in the app."
        ),
        "ready": (
            "**{title}**\n\n**Transcript:**\n{transcript}\n\n"
            "**Report:**\n{report}\n\n[Open in LogBook]({url})"
        ),
        "ready_long": ("**{title}**\n\n[Open in LogBook]({url})"),
        "ready_caption": "{title}\n{url}",
        "token_expired": (
            "**Session expired.**\nIf Telegram is still linked — send a message again."
        ),
        "limit_denied": (
            "**Upload denied.**\n{detail}\n\n"
            "Check your plan and limits in the LogBook app."
        ),
        "btn_profile": "Profile",
        "btn_reset": "Reset session",
        "btn_docs": "Documents",
        "btn_app": "Open LogBook",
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
    value = (user or {}).get("lang", "ru")
    return value if isinstance(value, str) and value else "ru"
