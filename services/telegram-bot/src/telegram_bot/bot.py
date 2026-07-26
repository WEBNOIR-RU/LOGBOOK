"""Telegram bot — polling-based handler for voice/audio/video messages."""

from __future__ import annotations

import logging
import os
import tempfile
from datetime import timedelta, timezone
from typing import Any, cast

from telegram import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    Message,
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


def _menu_keyboard(
    user: dict[str, Any] | None,
    *,
    app_url: str,
) -> InlineKeyboardMarkup:
    lang = lang_of(user)
    buttons: list[list[InlineKeyboardButton]] = []
    if user:
        buttons.append(
            [
                InlineKeyboardButton(t("btn_profile", lang), callback_data="me"),
                InlineKeyboardButton(t("btn_docs", lang), callback_data="docs"),
            ]
        )
        buttons.append(
            [
                InlineKeyboardButton(t("btn_lang", lang), callback_data="lang"),
                InlineKeyboardButton(t("btn_reset", lang), callback_data="reset"),
            ]
        )
    else:
        buttons.append(
            [
                InlineKeyboardButton(t("btn_app", lang), url=app_url),
            ]
        )
        buttons.append(
            [
                InlineKeyboardButton(t("btn_lang", lang), callback_data="lang"),
            ]
        )
    buttons.append([InlineKeyboardButton(t("btn_help", lang), callback_data="help")])
    return InlineKeyboardMarkup(buttons)


def _error_detail(payload: Any) -> str:
    if isinstance(payload, dict):
        detail = payload.get("detail")
        if isinstance(detail, str):
            return detail
        if isinstance(detail, list):
            return "; ".join(str(item) for item in detail)
        return str(payload)
    return str(payload)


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
        public_app_url: str = "https://app.log-book.tech",
    ) -> None:
        self._token = token
        self._api = api_client
        self._sessions = sessions
        self._tracker = document_tracker
        self._app_url = public_app_url.rstrip("/")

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
            # HTTP/SOCKS proxy for Bot API + long-polling getUpdates
            builder = builder.proxy(proxy).get_updates_proxy(proxy)
            logger.info("telegram_bot_using_proxy")

        self._app: Application[Any, Any, Any, Any, Any, Any] = builder.build()
        self._register_handlers()

    @property
    def app(self) -> Application[Any, Any, Any, Any, Any, Any]:
        return self._app

    def _kb(self, user: dict[str, Any] | None) -> InlineKeyboardMarkup:
        return _menu_keyboard(user, app_url=self._app_url)

    # -- lifecycle ----------------------------------------------------------

    async def start(self) -> None:
        await self._app.initialize()
        await self._sync_bot_profile()
        await self._app.start()
        updater = self._app.updater
        if updater is None:
            raise RuntimeError("telegram updater is not available")
        await updater.start_polling(allowed_updates=Update.ALL_TYPES)
        logger.info("telegram_bot_polling_started")

    async def _sync_bot_profile(self) -> None:
        """Keep BotFather display name / About aligned with SEO positioning."""
        name = "ЛОГБУК | AI База знаний встреч"
        about = (
            "Присылайте сюда голосовые или аудио созвонов. "
            "Я расшифрую запись, сгенерирую протокол и добавлю его "
            "в вашу базу знаний ЛОГБУК."
        )
        short = (
            "Голосовые и аудио созвонов → расшифровка, "
            "ИИ-протокол и база знаний ЛОГБУК."
        )
        bot = self._app.bot
        try:
            await bot.set_my_name(name=name)
            await bot.set_my_description(description=about)
            await bot.set_my_short_description(short_description=short)
            logger.info("telegram_bot_profile_synced")
        except Exception:
            logger.exception("telegram_bot_profile_sync_failed")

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
            ("reset", self._reset),
            ("logout", self._reset),
            ("me", self._me),
            ("docs", self._docs_cmd),
            ("lang", self._lang_cmd),
            ("type", self._type_cmd),
        ]
        for cmd, h in handlers:
            self._app.add_handler(CommandHandler(cmd, h))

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

    # -- session helpers ----------------------------------------------------

    async def _save_session_from_api(
        self,
        chat_id: int,
        payload: dict[str, Any],
        *,
        lang: str,
        telegram_user_id: str,
        report_type: int | None = None,
    ) -> dict[str, Any]:
        token = payload["access_token"]
        ws_id = 1
        workspaces = await self._api.get_workspaces(token)
        if workspaces:
            ws_id = int(workspaces[0].get("id") or 1)

        existing = await self._sessions.get(chat_id) or {}
        user_data: dict[str, Any] = {
            "access_token": token,
            "refresh_token": payload.get("refresh_token", ""),
            "ws_id": ws_id,
            "email": payload.get("email", existing.get("email", "?")),
            "handle": payload.get("handle", existing.get("handle", "")),
            "telegram_user_id": telegram_user_id,
            "lang": lang,
            "report_type": report_type
            if report_type is not None
            else existing.get("report_type", DEFAULT_REPORT_TYPE),
        }
        await self._sessions.save(chat_id, user_data)
        return user_data

    async def _resolve_user(
        self,
        chat_id: int,
        telegram_user_id: str,
        *,
        lang_hint: str | None = None,
    ) -> dict[str, Any] | None:
        """Return linked session, refreshing or re-issuing tokens as needed."""
        user = await self._sessions.get(chat_id)
        lang = lang_hint or lang_of(user)

        if user:
            token, ws_id = await self._ensure_valid_token(chat_id)
            if token:
                user["access_token"] = token
                if ws_id is not None:
                    user["ws_id"] = ws_id
                return cast(dict[str, Any], user)
            await self._sessions.delete(chat_id)

        result = await self._api.telegram_session(telegram_user_id=telegram_user_id)
        if not result or result.get("_error") or not result.get("access_token"):
            return None
        return await self._save_session_from_api(
            chat_id,
            result,
            lang=lang,
            telegram_user_id=telegram_user_id,
        )

    # -- command handlers ---------------------------------------------------

    async def _start(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        if not update.message or not update.effective_chat or not update.effective_user:
            return

        chat_id = update.effective_chat.id
        tg_user = update.effective_user
        telegram_user_id = str(tg_user.id)
        args = context.args or []
        existing = await self._sessions.get(chat_id)
        lang = lang_of(existing)

        if args:
            token = args[0].strip()
            msg = await update.message.reply_text("…")
            result = await self._api.confirm_telegram_link(
                token=token,
                telegram_user_id=telegram_user_id,
                telegram_username=tg_user.username,
                chat_id=chat_id,
            )
            if result and result.get("access_token"):
                linked = await self._save_session_from_api(
                    chat_id,
                    result,
                    lang=lang,
                    telegram_user_id=telegram_user_id,
                )
                await msg.edit_text(
                    t(
                        "link_ok",
                        lang,
                        email=linked.get("email", "?"),
                        handle=linked.get("handle", ""),
                    ),
                    reply_markup=self._kb(linked),
                )
                return

            status = result.get("status") if isinstance(result, dict) else None
            key = "link_taken" if status == 409 else "link_fail"
            await msg.edit_text(t(key, lang), reply_markup=self._kb(None))
            return

        user = await self._resolve_user(chat_id, telegram_user_id, lang_hint=lang)
        if user is not None:
            text = t(
                "start_auth",
                lang_of(user),
                email=user.get("email", "?"),
                handle=user.get("handle", ""),
            )
            await update.message.reply_text(text, reply_markup=self._kb(user))
        else:
            await update.message.reply_text(
                t("start_guest", lang),
                reply_markup=self._kb(None),
            )

    async def _help(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        if not update.message or not update.effective_chat:
            return
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        await update.message.reply_text(t("help", lang), reply_markup=self._kb(user))

    async def _menu(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        if not update.message or not update.effective_chat or not update.effective_user:
            return
        chat_id = update.effective_chat.id
        telegram_user_id = str(update.effective_user.id)
        user = await self._resolve_user(chat_id, telegram_user_id)
        lang = lang_of(user)
        text = t("menu_title", lang)
        if user:
            text += t(
                "menu_auth",
                lang,
                email=user.get("email", "?"),
                handle=user.get("handle", ""),
            )
        else:
            text += t("menu_guest", lang)
        text += t("menu_choose", lang)
        await update.message.reply_text(text, reply_markup=self._kb(user))

    async def _reset(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        if not update.message or not update.effective_chat:
            return
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        await self._sessions.delete(chat_id)
        await update.message.reply_text(
            t("session_reset", lang),
            reply_markup=self._kb(None),
        )

    async def _me(self, update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
        if not update.message or not update.effective_chat or not update.effective_user:
            return
        chat_id = update.effective_chat.id
        telegram_user_id = str(update.effective_user.id)
        user = await self._resolve_user(chat_id, telegram_user_id)
        lang = lang_of(user)
        if not user:
            await update.message.reply_text(
                t("not_linked", lang),
                reply_markup=self._kb(None),
            )
            return
        await update.message.reply_text(
            t(
                "profile",
                lang,
                email=user.get("email", "?"),
                handle=user.get("handle", ""),
            ),
            reply_markup=self._kb(user),
        )

    async def _docs_cmd(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        await self._show_docs(update, edit=False)

    async def _lang_cmd(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        if not update.message or not update.effective_chat:
            return
        chat_id = update.effective_chat.id
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        kb = InlineKeyboardMarkup(
            [
                [
                    InlineKeyboardButton(t("lang_ru", lang), callback_data="lang_ru"),
                    InlineKeyboardButton(t("lang_en", lang), callback_data="lang_en"),
                ],
            ]
        )
        await update.message.reply_text(t("lang_prompt", lang), reply_markup=kb)

    async def _type_cmd(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        if not update.message or not update.effective_chat or not update.effective_user:
            return
        chat_id = update.effective_chat.id
        telegram_user_id = str(update.effective_user.id)
        user = await self._resolve_user(chat_id, telegram_user_id)
        lang = lang_of(user)
        if not user:
            await update.message.reply_text(
                t("not_linked", lang),
                reply_markup=self._kb(None),
            )
            return

        args = (update.message.text or "").split()
        if len(args) < 2:
            rtypes = dict(DEFAULT_REPORT_TYPES)
            lines = ["**Типы протоколов:**\n"]
            for num, (tid, tname) in enumerate(sorted(rtypes.items()), start=1):
                current = (
                    "(текущий)"
                    if user.get("report_type", DEFAULT_REPORT_TYPE) == tid
                    else ""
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
        if query is None or update.effective_chat is None:
            return
        await query.answer()
        chat_id = update.effective_chat.id
        tg_user = update.effective_user
        telegram_user_id = str(tg_user.id) if tg_user else ""
        user = await self._sessions.get(chat_id)
        lang = lang_of(user)
        data = query.data

        if data == "me":
            resolved = (
                await self._resolve_user(chat_id, telegram_user_id, lang_hint=lang)
                if telegram_user_id
                else None
            )
            if resolved:
                await query.edit_message_text(
                    t(
                        "profile",
                        lang_of(resolved),
                        email=resolved.get("email", "?"),
                        handle=resolved.get("handle", ""),
                    ),
                    reply_markup=self._kb(resolved),
                )
            else:
                await query.edit_message_text(
                    t("not_linked", lang),
                    reply_markup=self._kb(None),
                )

        elif data == "reset":
            await self._sessions.delete(chat_id)
            await query.edit_message_text(
                t("session_reset", lang),
                reply_markup=self._kb(None),
            )

        elif data == "docs":
            await self._show_docs(update, edit=True)

        elif data == "lang":
            kb = InlineKeyboardMarkup(
                [
                    [
                        InlineKeyboardButton(
                            t("lang_ru", lang), callback_data="lang_ru"
                        ),
                        InlineKeyboardButton(
                            t("lang_en", lang), callback_data="lang_en"
                        ),
                    ],
                ]
            )
            await query.edit_message_text(t("lang_prompt", lang), reply_markup=kb)

        elif data in ("lang_ru", "lang_en"):
            new_lang = data.split("_")[1]
            if user:
                user["lang"] = new_lang
                await self._sessions.save(chat_id, user)
            await query.edit_message_text(
                t("lang_set", new_lang),
                reply_markup=self._kb(user),
            )

        elif data == "help":
            await query.edit_message_text(
                t("help", lang),
                reply_markup=self._kb(user),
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

    async def _show_docs(self, update: Update, *, edit: bool = False) -> None:
        chat = update.effective_chat
        tg_user = update.effective_user
        if chat is None or tg_user is None:
            return

        chat_id = chat.id
        telegram_user_id = str(tg_user.id)
        user = await self._resolve_user(chat_id, telegram_user_id)
        lang = lang_of(user)

        if not user:
            txt = t("not_linked", lang)
            if edit and update.callback_query:
                await update.callback_query.edit_message_text(txt)
            elif update.message:
                await update.message.reply_text(txt, reply_markup=self._kb(None))
            return

        if edit and update.callback_query:
            edited = await update.callback_query.edit_message_text(
                t("docs_loading", lang)
            )
            msg = edited if isinstance(edited, Message) else None
        elif update.message:
            msg = await update.message.reply_text(t("docs_loading", lang))
        else:
            return
        if msg is None:
            return

        token, ws_id = await self._ensure_valid_token(chat_id)
        if not token:
            await msg.edit_text(t("token_expired", lang))
            return

        try:
            docs = await self._api.list_documents(token, ws_id or 1)
            if not docs:
                await msg.edit_text(t("docs_empty", lang))
                return

            lines = ["**Документы:**\n"]
            for d in docs:
                if not isinstance(d, dict):
                    continue
                sid = d.get("id", "?")
                title = (d.get("title") or "?").replace("[", "(").replace("]", ")")
                date = (d.get("created_at") or "")[:10]
                lines.append(f"#{sid} {title} — {date}")
            await msg.edit_text("\n".join(lines))
        except Exception as exc:
            await msg.edit_text(f"{exc}")

    # -- audio / voice / video ----------------------------------------------

    async def _handle_audio(
        self, update: Update, context: ContextTypes.DEFAULT_TYPE
    ) -> None:
        message = update.message
        if not message or not update.effective_chat or not update.effective_user:
            return

        chat_id = update.effective_chat.id
        telegram_user_id = str(update.effective_user.id)
        user = await self._resolve_user(chat_id, telegram_user_id)
        if not user:
            await message.reply_text(
                t("not_linked", "ru"),
                reply_markup=self._kb(None),
            )
            return

        token, ws_id = await self._ensure_valid_token(chat_id)
        if not token:
            await message.reply_text(
                t("token_expired", lang_of(user)),
                reply_markup=self._kb(None),
            )
            return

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
            title_prefix = getattr(message.video, "file_name", None) or "Видео"
            duration = message.video.duration or 0
            duration_str = f"{duration // 60}:{duration % 60:02d}"
        elif (
            message.document
            and message.document.mime_type
            and message.document.mime_type.startswith("audio/")
        ):
            file_id = message.document.file_id
            file_name = message.document.file_name or ""
            file_ext = f".{file_name.split('.')[-1]}" if "." in file_name else ".bin"
            title_prefix = file_name or "Документ"
        else:
            await message.reply_text("Отправь голосовое, видео или аудио.")
            return

        status_msg = await message.reply_text("Скачиваю...")

        try:
            tg_file = await context.bot.get_file(file_id)
            with tempfile.NamedTemporaryFile(suffix=file_ext, delete=False) as tmp:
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
                ws_id or 1,
                tmp_path,
                title,
                user.get("report_type", DEFAULT_REPORT_TYPE),
                duration_seconds=duration if duration > 0 else None,
            )
            os.unlink(tmp_path)

            if result is None:
                await status_msg.edit_text("Ошибка загрузки.")
                return

            status_code = (
                result.get("status") if isinstance(result.get("status"), int) else 0
            )
            body = result if status_code == 0 else result.get("body", result)

            if status_code in (401, 403, 402, 429):
                await status_msg.edit_text(
                    t(
                        "limit_denied",
                        lang_of(user),
                        detail=_error_detail(body),
                    )
                )
                return

            if status_code in (200, 201) or (
                status_code == 0 and isinstance(result.get("id"), int)
            ):
                doc_id = body.get("id") if isinstance(body, dict) else result.get("id")
                if isinstance(doc_id, int):
                    logger.info(
                        "upload user=%s doc=%s title=%s",
                        user.get("email"),
                        doc_id,
                        title,
                    )
                    self._tracker.add(
                        doc_id,
                        {
                            "chat_id": chat_id,
                            "title": title,
                            "duration": duration,
                        },
                    )
                dur = duration_str if message.voice else f"{size_mb:.1f} MB"
                await status_msg.edit_text(
                    t("sent", lang_of(user), title=title, dur=dur)
                )
            else:
                await status_msg.edit_text(
                    t(
                        "limit_denied",
                        lang_of(user),
                        detail=_error_detail(body),
                    )
                )
        except Exception as exc:
            logger.exception("audio_handler_error")
            try:
                await status_msg.edit_text(f"{exc}")
            except Exception:
                logger.debug("status_edit_failed", exc_info=True)

    # -- token management ---------------------------------------------------

    async def _ensure_valid_token(self, chat_id: int) -> tuple[str | None, int | None]:
        """Return (token, ws_id) or (None, None) if token is expired."""
        user = await self._sessions.get(chat_id)
        if not user:
            return None, None

        token = user.get("access_token")
        refresh_tok = user.get("refresh_token")
        ws_id = user.get("ws_id", 1)

        me = await self._api.get_me(token)
        if me is not None:
            return token, ws_id

        if refresh_tok:
            new_tokens = await self._api.refresh_token(refresh_tok)
            if new_tokens:
                user["access_token"] = new_tokens["access_token"]
                user["refresh_token"] = new_tokens.get("refresh_token", refresh_tok)
                await self._sessions.save(chat_id, user)
                logger.info("token_refreshed user=%s", user.get("email"))
                return user["access_token"], ws_id

        return None, None
