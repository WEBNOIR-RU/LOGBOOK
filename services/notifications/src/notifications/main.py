"""notifications FastAPI application (broker consumer)."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from logbook_common.broker import BrokerSupervisor
from logbook_common.logging import configure_logging
from logbook_common.messaging import BrokerTopology
from logbook_common.worker import boot_worker, shutdown_worker

from notifications.handler import make_handler
from notifications.settings import Settings, get_settings

logger = logging.getLogger("notifications")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    app.state.settings = settings

    def _handler_factory(topology: BrokerTopology) -> Any:
        return make_handler(topology, settings)

    supervisor = await boot_worker(
        service_name=settings.service_name,
        rabbitmq_url=settings.rabbitmq_url,
        handler_factory=_handler_factory,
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


app = FastAPI(title="LOGBOOK notifications", version="0.1.0", lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, Any]:
    """Liveness probe (HTTP only for ops; business traffic is via RabbitMQ)."""
    settings: Settings = app.state.settings
    supervisor: BrokerSupervisor | None = getattr(
        app.state,
        "broker_supervisor",
    )
    connected = supervisor.connected if supervisor is not None else False
    return {
        "status": "ok" if connected else "degraded",
        "service": settings.service_name,
        "rabbitmq": connected,
        "transport": "rabbitmq",
    }
