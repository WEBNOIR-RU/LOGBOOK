"""Telegram bot — polling-based handler for voice/audio/video messages."""

from __future__ import annotations

import logging
import os
import tempfile
from datetime import timedelta, timezone
from typing import Any

from telegram import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    Update,
)
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
    Defaults,
    MessageHandler,
    filters,
)

from telegram_bot.api_client import LogBookClient
from telegram_bot.i18n import lang_of, t

logger = logging.getLogger("telegram_bot.bot")

MSK = timezone(timedelta(hours=3))
DEFAULT_REPORT_TYPE = 1
DEFAULT_REPORT_TYPES: dict[int, str] = {1: "Протокол встречи", 4: "Улучшение записи"}
MAX_TG_CAPTION = 1024
MAX_TG_MESSAGE = 4096


# ---------------------------------------------------------------------------
# Inline keyboard builders
# ---------------------------------------------------------------------------

def _menu_keyboard(user: dict[str, Any] | None) -> InlineKeyboardMarkup:
    lang = lang_of(user)
    buttons: list[list[InlineKeyboardButton]] = []
    if user:
        buttons.append([
            InlineKeyboardButton(t("btn_profile", lang), callback_data="me"),
            InlineKeyboardButton(t("btn_docs", lang), callback_data="docs"),
        ])
        buttons.append([
            InlineKeyboardButton(t("btn_lang", lang), callback_data="lang"),
            InlineKeyboardButton(t("btn_logout", lang), callback_data="logout"),
        ])
    else:
        buttons.append([
            InlineKeyboardButton(t("btn_login", lang), callback_data="login"),
        ])
        buttons.append([
            InlineKeyboardButton(t("btn_lang", lang), callback_data="lang"),
        ])
    buttons.append([InlineKeyboardButton(t("btn_help", lang), callback_data="help")])
    return InlineKeyboardMarkup(buttons)


# ---------------------------------------------------------------------------
# TelegramBot
# ---------------------------------------------------------------------------

class TelegramBot:
    """Wraps python-telegram-bot Application with LogBook integration."""

    def __init__(
        self,
        token: str,
        *,
        api_client: LogBookClient,
        sessions: Any,  # UserSessions
        document_tracker: Any,  # DocumentTracker
        proxy: str | None = None,
    ) -> None:
        self._token = token
        self._api = api_client
        self._sessions = sessions
        self._tracker = document_tracker

        defaults = Defaults(parse_mode="Markdown")
        builder = (
            Application.builder()
            .defaults(defaults)
            .token(token)
            .connect_timeout(30)
            .read_timeout(60)
            .write_timeout(60)
            .pool_timeout(300)
        )
        if proxy:
            builder = builder.proxy(proxy).get_updates_proxy(proxy)

        self._app: Application = builder.build()
        self._register_handlers()

    @property
    def app(self) -> Application:
        return self._app

    # -- lifecycle ----------------------------------------------------------

    async def start(self) -> None:
        await self._app.initialize()
        await self._app.start()
        await self._app.updater.start_polling(allowed_updates=Update.ALL_TYPES)
        logger.info("telegram_bot_polling_started")

    async def stop(self) -> None:
        if self._app.updater is not None:
            await self._app.updater.stop()
        await self._app.stop()
        await self._app.shutdown()
        logger.info("telegram_bot_stopped")

    async def send_message(self, chat_id: int, text: str) -> None:
        """Send Markdown message to a Telegram user."""
        await self._app.bot.send_message(
            chat_id=chat_id,
            text=text,
        )

    # -- handler registration -----------------------------------------------

    def _register_handlers(self) -> None:
        handlers: list[tuple[str, Any]] = [
            ("start", self._start),
            ("help", self._help),
            ("menu", self._menu),
            ("login", self._login),
            ("logout", self._logout),
            ("me", self._me),
            ("docs", self._docs_cmd),
            ("lang", self._lang_cmd),
            ("type", self._type_cmd),
        ]
        for cmd, h in handlers:
            self._app.add_handler(CommandHandler(cmd, h))  # type: ignore[arg-type]

        self._app.add_handler(CallbackQueryHandler(self._button_callback))
        self._app.add_handler(
            MessageHandler(
                filters.VOICE
                | filters.AUDIO
                | filters.Document.AUDIO
                | filters.VIDEO
                | filters.VIDEO_NOTE,
                self._handle_audio,
            )
        )

    # -- command handlers ---------------------------------------------------

    async def _start(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        text = t(
            "start_auth" if user else "start_guest",
            lang,
            email=user.get("email", "?") if user else "",
        )
        await update.message.reply_text(text, reply_markup=_menu_keyboard(user))

    async def _help(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        await update.message.reply_text(
            t("help", lang), reply_markup=_menu_keyboard(user)
        )

    async def _menu(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        text = t("menu_title", lang)
        text += t(
            "menu_auth" if user else "menu_guest",
            lang,
            email=user.get("email", "?") if user else "",
        )
        text += t("menu_choose", lang)
        await update.message.reply_text(text, reply_markup=_menu_keyboard(user))

    async def _login(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        chat_id = update.effective_chat.id
        args = context.args or []
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)

        if len(args) < 2:
            await update.message.reply_text(t("login_format", lang))
            return

        email = args[0]
        # Password may contain spaces; last numeric arg is optional ws_id
        ws_id: int | None = None
        if len(args) >= 3 and args[-1].isdigit():
            ws_id = int(args[-1])
            password = "".join(args[1:-1])
        else:
            password = "".join(args[1:])

        msg = await update.message.reply_text(t("logging_in", lang))
        result = await self._api.login(email, password)

        if not result:
            await msg.edit_text(t("login_fail", lang))
            return

        token = result.get("access_token", "")
        refresh_tok = result.get("refresh_token", "")

        # Auto-detect workspace
        if ws_id is None:
            workspaces = await self._api.get_workspaces(token)
            if workspaces:
                ws_id = workspaces[0].get("id")
            if ws_id is None:
                await msg.edit_text(t("login_fail_ws", lang))
                return

        user_data: dict[str, Any] = {
            "access_token": token,
            "refresh_token": refresh_tok,
            "ws_id": ws_id,
            "email": email,
            "lang": lang,
            "report_type": DEFAULT_REPORT_TYPE,
        }
        await self._sessions.save(chat_id, user_data)
        await msg.edit_text(t("login_ok", lang, email=email))

    async def _logout(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        if not user:
            await update.message.reply_text(t("not_logged", lang))
            return
        await self._sessions.delete(chat_id)
        await update.message.reply_text(t("logged_out", lang))

    async def _me(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        if not user:
            await update.message.reply_text(t("not_logged", lang))
            return
        await update.message.reply_text(
            t("profile", lang, email=user.get("email", "?"))
        )

    async def _docs_cmd(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        await self._show_docs(update, edit=False)

    async def _lang_cmd(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        kb = InlineKeyboardMarkup([
            [
                InlineKeyboardButton(t("lang_ru", lang), callback_data="lang_ru"),
                InlineKeyboardButton(t("lang_en", lang), callback_data="lang_en"),
            ],
        ])
        await update.message.reply_text(t("lang_prompt", lang), reply_markup=kb)

    async def _type_cmd(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        if not user:
            await update.message.reply_text(t("not_logged", lang))
            return

        args = (update.message.text or "").split()
        if len(args) < 2:
            rtypes = dict(DEFAULT_REPORT_TYPES)
            lines = ["**Типы протоколов:**\n"]
            for num, (tid, tname) in enumerate(
                sorted(rtypes.items()), start=1
            ):
                current = (
                    "(текущий)" if user.get("report_type", DEFAULT_REPORT_TYPE) == tid else ""
                )
                lines.append(f" {num} — {tname} {current}")
            lines.append("\nСменить: `/type НОМЕР`")
            await update.message.reply_text("\n".join(lines))
            return

        try:
            new_num = int(args[1])
        except ValueError:
            await update.message.reply_text("Укажи номер типа, например: `/type 1`")
            return

        rtypes = dict(DEFAULT_REPORT_TYPES)
        type_order = [
            (tid, tname)
            for i, (tid, tname) in enumerate(sorted(rtypes.items()), start=1)
            if i == new_num
        ]
        if not type_order:
            await update.message.reply_text(
                f"Нет такого типа. Доступны: 1–{len(rtypes)}"
            )
            return

        new_type, tname = type_order[0]
        user["report_type"] = new_type
        await self._sessions.save(chat_id, user)
        await update.message.reply_text(f"Тип: **{tname}**")

    # -- callbacks ----------------------------------------------------------

    async def _button_callback(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        query = update.callback_query
        await query.answer()
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)

        data = query.data

        if data == "me":
            if user:
                await query.edit_message_text(
                    t("profile", lang, email=user.get("email", "?")),
                    reply_markup=_menu_keyboard(user),
                )
            else:
                await query.edit_message_text(
                    t("not_logged", lang), reply_markup=_menu_keyboard(None)
                )

        elif data == "logout":
            if user:
                await self._sessions.delete(chat_id)
                await query.edit_message_text(
                    t("logged_out", lang), reply_markup=_menu_keyboard(None)
                )
            else:
                await query.edit_message_text(t("not_logged", lang))

        elif data == "login":
            await query.edit_message_text(
                t("login_format", lang), reply_markup=_menu_keyboard(None)
            )

        elif data == "docs":
            await self._show_docs(update, edit=True)

        elif data == "lang":
            kb = InlineKeyboardMarkup([
                [
                    InlineKeyboardButton(t("lang_ru", lang), callback_data="lang_ru"),
                    InlineKeyboardButton(t("lang_en", lang), callback_data="lang_en"),
                ],
            ])
            await query.edit_message_text(t("lang_prompt", lang), reply_markup=kb)

        elif data in ("lang_ru", "lang_en"):
            new_lang = data.split("_")[1]
            if user:
                user["lang"] = new_lang
                await self._sessions.save(chat_id, user)
            await query.edit_message_text(
                t("lang_set", new_lang), reply_markup=_menu_keyboard(user)
            )

        elif data == "help":
            await query.edit_message_text(
                t("help", lang), reply_markup=_menu_keyboard(user)
            )

        elif data is not None and data.startswith("type:"):
            try:
                new_type = int(data.split(":")[1])
            except ValueError:
                return
            rtypes = dict(DEFAULT_REPORT_TYPES)
            if new_type in rtypes and user:
                user["report_type"] = new_type
                await self._sessions.save(chat_id, user)
                await query.edit_message_text(f"Тип: **{rtypes[new_type]}**")

    # -- document listing ---------------------------------------------------

    async def _show_docs(
        self, update: Update, *, edit: bool = False
    ) -> None:
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)

        if not user:
            txt = t("not_logged", lang)
            await (
                update.callback_query.edit_message_text(txt)
                if edit
                else update.message.reply_text(txt)
            )
            return

        msg = await (
            update.callback_query.edit_message_text(t("docs_loading", lang))
            if edit
            else update.message.reply_text(t("docs_loading", lang))
        )

        token, ws_id = await self._ensure_valid_token(chat_id)
        if not token:
            await msg.edit_text(t("token_expired", lang))
            return

        try:
            docs = await self._api.list_documents(token, ws_id)
            if not docs:
                await msg.edit_text(t("docs_empty", lang))
                return

            lines = ["**Документы:**\n"]
            for d in docs:
                if not isinstance(d, dict):
                    continue
                sid = d.get("id", "?")
                icon = "" if d.get("status") == "ready" else ""
                title = (d.get("title") or "?").replace("[", "(").replace("]", ")")
                date = (d.get("created_at") or "")[:10]
                lines.append(f"#{sid} {icon} {title} — {date}")
            await msg.edit_text("\n".join(lines))
        except Exception as exc:
            await msg.edit_text(f"{exc}")

    # -- audio / voice / video ----------------------------------------------

    async def _handle_audio(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        message = update.message
        if not message:
            return

        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        if not user:
            await message.reply_text("`/login email пароль`")
            return

        token, ws_id = await self._ensure_valid_token(chat_id)
        if not token:
            await message.reply_text(t("token_expired", lang_of(user)))
            return

        # Determine file to download
        file_id: str | None = None
        file_ext = ".ogg"
        title_prefix = ""
        duration_str = ""
        duration = 0

        if message.voice:
            file_id = message.voice.file_id
            file_ext = ".ogg"
            title_prefix = "Голосовое"
            duration = message.voice.duration or 0
            duration_str = f"{duration // 60}:{duration % 60:02d}"
        elif message.audio:
            file_id = message.audio.file_id
            file_ext = ".mp3"
            title_prefix = message.audio.title or "Аудио"
        elif message.video_note:
            file_id = message.video_note.file_id
            file_ext = ".mp4"
            title_prefix = "Видеосообщение"
            duration = message.video_note.duration or 0
            duration_str = f"{duration // 60}:{duration % 60:02d}"
        elif message.video:
            file_id = message.video.file_id
            file_ext = ".mp4"
            title_prefix = message.video.title or "Видео"
            duration = message.video.duration or 0
            duration_str = f"{duration // 60}:{duration % 60:02d}"
        elif (
            message.document
            and message.document.mime_type
            and message.document.mime_type.startswith("audio/")
        ):
            file_id = message.document.file_id
            file_ext = (
                f".{message.document.file_name.split('.')[-1]}"
                if "." in (message.document.file_name or "")
                else ".bin"
            )
            title_prefix = message.document.file_name or "Документ"
        else:
            await message.reply_text("Отправь голосовое, видео или аудио.")
            return

        status_msg = await message.reply_text("Скачиваю...")

        try:
            tg_file = await context.bot.get_file(file_id)
            with tempfile.NamedTemporaryFile(
                suffix=file_ext, delete=False
            ) as tmp:
                tmp_path = tmp.name
            await tg_file.download_to_drive(tmp_path)
            size_mb = os.path.getsize(tmp_path) / (1024 * 1024)

            await status_msg.edit_text(
                t("uploading", lang_of(user), size=f"{size_mb:.1f}")
            )

            msk_time = message.date.astimezone(MSK)
            title = f"{title_prefix} — {msk_time.strftime('%d.%m.%Y %H:%M')}"

            result = await self._api.upload_document(
                token,
                ws_id,
                tmp_path,
                title,
                user.get("report_type", DEFAULT_REPORT_TYPE),
            )
            os.unlink(tmp_path)

            if result is None:
                await status_msg.edit_text("Ошибка загрузки.")
                return

            status_code = (
                result.get("status")
                if isinstance(result.get("status"), int)
                else 0
            )
            body = result if status_code == 0 else result.get("body", result)

            if status_code in (200, 201) or (
                status_code == 0 and isinstance(result.get("id"), int)
            ):
                doc_id = (
                    body.get("id")
                    if isinstance(body, dict)
                    else result.get("id")
                )
                if isinstance(doc_id, int):
                    logger.info(
                        "upload user=%s doc=%s title=%s",
                        user.get("email"),
                        doc_id,
                        title,
                    )
                    self._tracker.add(
                        doc_id,
                        {"chat_id": chat_id, "title": title, "duration": duration},
                    )
                dur = (
                    duration_str
                    if message.voice
                    else f"{size_mb:.1f} MB"
                )
                await status_msg.edit_text(
                    t("sent", lang_of(user), title=title, dur=dur)
                )
            else:
                await status_msg.edit_text(
                    f"Ошибка: {status_code}\n{body}"
                )
        except Exception as exc:
            logger.exception("audio_handler_error")
            try:
                await status_msg.edit_text(f"{exc}")
            except Exception:
                pass

    # -- token management ---------------------------------------------------

    async def _ensure_valid_token(
        self, chat_id: int
    ) -> tuple[str | None, int | None]:
        """Return (token, ws_id) or (None, None) if token is expired."""
        user = await self._sessions.get(chat_id)
        if not user:
            return None, None

        token = user.get("access_token")
        refresh_tok = user.get("refresh_token")
        ws_id = user.get("ws_id", 1)

        # Quick check
        me = await self._api.get_me(token)
        if me is not None:
            return token, ws_id

        # Try refresh
        if refresh_tok:
            new_tokens = await self._api.refresh_token(refresh_tok)
            if new_tokens:
                user["access_token"] = new_tokens["access_token"]
                user["refresh_token"] = new_tokens.get(
                    "refresh_token", refresh_tok
                )
                await self._sessions.save(chat_id, user)
                logger.info(
                    "token_refreshed user=%s", user.get("email")
                )
                return user["access_token"], ws_id

        return None, None
