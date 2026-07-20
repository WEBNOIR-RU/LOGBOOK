"""telegram-bot FastAPI application (broker consumer)."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from logbook_common.broker import BrokerSupervisor
from logbook_common.logging import configure_logging
from logbook_common.worker import boot_worker, shutdown_worker

from telegram_bot.settings import get_settings

logger = logging.getLogger("telegram-bot")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    app.state.settings = settings
    supervisor = await boot_worker(
        service_name=settings.service_name,
        rabbitmq_url=settings.rabbitmq_url,
    )
    app.state.broker_supervisor = supervisor
    app.state.broker = supervisor.topology
    logger.info(
        "%s_ready transport=rabbitmq connected=%s",
        settings.service_name,
        supervisor.connected,
    )
    yield
    await shutdown_worker(supervisor)


app = FastAPI(title="LOGBOOK telegram-bot", version="0.1.0", lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, Any]:
    """Liveness probe (HTTP only for ops; business traffic is via RabbitMQ)."""
    settings = app.state.settings
    supervisor: BrokerSupervisor | None = getattr(
        app.state,
        "broker_supervisor",
        None,
    )
    connected = supervisor.connected if supervisor is not None else False
    return {
        "status": "ok" if connected else "degraded",
        "service": settings.service_name,
        "rabbitmq": connected,
        "transport": "rabbitmq",
    }
