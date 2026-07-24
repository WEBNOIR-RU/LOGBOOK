"""telegram-bot FastAPI application — Telegram polling + RabbitMQ consumers."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from typing import Any

from fastapi import FastAPI
from logbook_common.broker import BrokerSupervisor
from logbook_common.logging import configure_logging
from logbook_common.messaging import BrokerTopology, start_consumer

from telegram_bot.api_client import LogBookClient
from telegram_bot.bot import TelegramBot
from telegram_bot.events import DocumentTracker
from telegram_bot.handler import make_handler, set_send_message_impl
from telegram_bot.sessions import UserSessions
from telegram_bot.settings import Settings, get_settings

logger = logging.getLogger("telegram-bot")


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    app.state.settings = settings

    # -- Subsystems ---------------------------------------------------------
    sessions = UserSessions(settings.redis_url)
    api_client = LogBookClient(
        settings.api_gateway_url,
        bot_secret=settings.telegram_bot_internal_secret,
    )

    supervisor: BrokerSupervisor | None = None
    bot: TelegramBot | None = None
    tracker: DocumentTracker | None = None

    token = settings.telegram_bot_token.strip()
    proxy = (settings.telegram_proxy or "").strip() or None
    if token:
        bot = TelegramBot(
            token,
            api_client=api_client,
            sessions=sessions,
            document_tracker=None,  # wired after tracker is created
            proxy=proxy,
            public_app_url=settings.public_app_url,
        )
        if proxy:
            logger.info("telegram_bot_proxy_enabled")
        else:
            logger.info("telegram_bot_proxy_disabled")
    else:
        logger.warning(
            "telegram_bot_token_missing — HTTP/RabbitMQ up, polling disabled",
        )

    # -- RabbitMQ supervisor (custom _on_ready for dual consumer) -----------
    async def _on_ready(topology: BrokerTopology) -> None:
        """Called on every (re)connect — declare both consumers."""
        nonlocal tracker

        # 1. Command consumer (telegram_bot.commands)
        cmd_handler = make_handler(topology, settings)
        await start_consumer(topology, settings.service_name, cmd_handler)

        # 2. Events consumer (platform.events) — document readiness
        tracker = DocumentTracker(
            topology,
            on_ready=_on_document_ready,
            fallback_seconds=settings.polling_fallback_seconds,
        )

        async def _fallback_poll() -> None:
            """Check all pending documents via API."""
            if tracker is None:
                return
            for doc_id, info in list(tracker._pending.items()):
                await _on_document_ready(doc_id, info)

        await tracker.start(_fallback_poll)

        # Wire tracker into the bot
        if bot is not None:
            bot._tracker = tracker

    supervisor = BrokerSupervisor(
        settings.rabbitmq_url,
        on_ready=_on_ready,
        prefetch_count=5,
    )
    await supervisor.start()
    for _ in range(20):
        if supervisor.connected:
            break
        await asyncio.sleep(0.25)

    # Register send_message bridge (handler → bot) when polling is enabled
    if bot is not None:
        set_send_message_impl(bot.send_message)
        await bot.start()

    app.state.broker_supervisor = supervisor
    app.state.broker = supervisor.topology
    app.state.bot = bot
    app.state.sessions = sessions
    app.state.api_client = api_client
    app.state.document_tracker = tracker

    logger.info(
        "telegram_bot_ready transport=rabbitmq connected=%s token_set=%s",
        supervisor.connected,
        bool(token),
    )

    yield

    # -- Shutdown (reverse order) -------------------------------------------
    if tracker is not None:
        await tracker.stop()

    if bot is not None:
        try:
            await bot.stop()
        except Exception:
            logger.exception("bot_stop_failed")

    if supervisor is not None:
        await supervisor.stop()

    await api_client.close()
    await sessions.close()

    logger.info("telegram_bot_shutdown_complete")


async def _on_document_ready(
    doc_id: int,
    info: dict[str, Any],
) -> None:
    """Called when a tracked document is potentially ready.

    Fetches document detail and sends results to the Telegram user.
    """
    # Access app state (module-level import = lazy, safe in lifespan)
    import logging as _logging

    _logger = _logging.getLogger("telegram_bot.events")

    try:
        _app = app  # FastAPI module-level instance
    except NameError:
        _logger.error("app not available in _on_document_ready")
        return

    api_client: LogBookClient = _app.state.api_client
    sessions: UserSessions = _app.state.sessions
    bot: TelegramBot | None = getattr(_app.state, "bot", None)
    tracker: DocumentTracker = _app.state.document_tracker

    chat_id = info.get("chat_id")
    title = str(info.get("title") or "Документ")

    if bot is None:
        _logger.warning("bot_disabled skip delivery doc_id=%s", doc_id)
        return

    if not chat_id:
        _logger.warning("no chat_id in pending info doc_id=%s", doc_id)
        tracker.remove(doc_id)
        return

    # Get user token
    user = await sessions.get(chat_id)
    if not user:
        _logger.warning("no session for chat_id=%s doc_id=%s", chat_id, doc_id)
        tracker.remove(doc_id)
        return

    token = user.get("access_token")
    if not isinstance(token, str) or not token:
        _logger.warning("no access_token for chat_id=%s doc_id=%s", chat_id, doc_id)
        return
    ws_id = user.get("ws_id", 1)

    # Fetch document
    doc = await api_client.get_document(token, doc_id)
    if doc is None:
        return  # will retry on next event/poll

    transcription = doc.get("transcription", {}) if isinstance(doc, dict) else {}
    report = doc.get("report", {}) if isinstance(doc, dict) else {}

    t_status = str(transcription.get("status") or "")
    r_status = str(report.get("status") or "")

    from telegram_bot.i18n import lang_of, t

    lang = lang_of(user)

    if t_status == "failed" or r_status == "failed":
        detail_parts: list[str] = []
        t_err = transcription.get("error_message")
        if isinstance(t_err, str) and t_err.strip():
            detail_parts.append(f"Транскрибация: {t_err.strip()}")
        r_err = report.get("error_message")
        if isinstance(r_err, str) and r_err.strip():
            detail_parts.append(f"Отчёт: {r_err.strip()}")
        detail = "\n".join(detail_parts) if detail_parts else "Ошибка обработки"
        try:
            await bot.send_message(
                chat_id,
                t("failed", lang, title=title, detail=detail),
            )
        except Exception:
            _logger.exception(
                "document_failure_delivery_failed doc_id=%s chat_id=%s",
                doc_id,
                chat_id,
            )
        tracker.remove(doc_id)
        return

    if t_status not in ("succeeded", "ready") or r_status not in ("ready",):
        return  # not ready yet

    # Document is ready — build message
    transcript_text = str(transcription.get("text") or "")
    report_md = str(report.get("content_markdown") or "")
    duration = info.get("duration", 999)

    settings: Settings = _app.state.settings
    public_url = f"{settings.public_app_url}/workspace/{ws_id}/document/{doc_id}"

    # For short recordings include transcript + report in caption
    if duration < 300 and transcript_text:
        short_transcript = transcript_text[:900] + (
            "..." if len(transcript_text) > 900 else ""
        )
        short_report = report_md[:900] + ("..." if len(report_md) > 900 else "")
        text = t(
            "ready",
            lang,
            title=title,
            transcript=short_transcript,
            report=short_report,
            url=public_url,
        )
    else:
        text = t("ready_long", lang, title=title, url=public_url)

    # Send result to user
    try:
        await bot.send_message(chat_id, text)

        # For long recordings — send transcript + report as files
        if transcript_text and duration >= 300:
            import os
            import tempfile

            with tempfile.NamedTemporaryFile(
                mode="w", suffix=".txt", delete=False, encoding="utf-8"
            ) as f:
                f.write(transcript_text)
                transcript_path = f.name
            try:
                with open(transcript_path, "rb") as doc_file:
                    await bot.app.bot.send_document(
                        chat_id=chat_id,
                        document=doc_file,
                        filename=f"{title}_transcript.txt",
                    )
            finally:
                os.unlink(transcript_path)

        if report_md:
            import os
            import tempfile

            with tempfile.NamedTemporaryFile(
                mode="w", suffix=".md", delete=False, encoding="utf-8"
            ) as f:
                f.write(report_md)
                report_path = f.name
            try:
                with open(report_path, "rb") as doc_file:
                    await bot.app.bot.send_document(
                        chat_id=chat_id,
                        document=doc_file,
                        filename=f"{title}_report.md",
                    )
            finally:
                os.unlink(report_path)

        _logger.info("document_delivered doc_id=%s chat_id=%s", doc_id, chat_id)
    except Exception:
        _logger.exception(
            "document_delivery_failed doc_id=%s chat_id=%s",
            doc_id,
            chat_id,
        )

    tracker.remove(doc_id)


app = FastAPI(title="LOGBOOK telegram-bot", version="0.2.0", lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, Any]:
    """Liveness probe."""
    settings: Settings = app.state.settings
    supervisor: BrokerSupervisor | None = getattr(app.state, "broker_supervisor", None)
    connected = supervisor.connected if supervisor is not None else False
    token_set = bool(settings.telegram_bot_token)
    ready = connected and token_set
    return {
        "status": "ok" if ready else "degraded",
        "service": settings.service_name,
        "rabbitmq": connected,
        "telegram_token_set": token_set,
        "transport": "rabbitmq",
    }
