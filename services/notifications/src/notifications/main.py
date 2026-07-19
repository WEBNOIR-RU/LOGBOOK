"""notifications FastAPI application (broker consumer)."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from logbook_common.logging import configure_logging
from logbook_common.messaging import BrokerTopology
from logbook_common.worker import boot_worker, shutdown_worker

from notifications.settings import get_settings

logger = logging.getLogger("notifications")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    app.state.settings = settings
    topology = await boot_worker(
        service_name=settings.service_name,
        rabbitmq_url=settings.rabbitmq_url,
    )
    app.state.broker = topology
    logger.info("%s_ready transport=rabbitmq", settings.service_name)
    yield
    await shutdown_worker(topology)


app = FastAPI(title="LOGBOOK notifications", version="0.1.0", lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, Any]:
    """Liveness probe (HTTP only for ops; business traffic is via RabbitMQ)."""
    settings = app.state.settings
    broker: BrokerTopology | None = getattr(app.state, "broker", None)
    return {
        "status": "ok" if broker is not None else "degraded",
        "service": settings.service_name,
        "rabbitmq": broker is not None,
        "transport": "rabbitmq",
    }
