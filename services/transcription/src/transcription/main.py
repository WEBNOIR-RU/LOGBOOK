"""transcription FastAPI application (broker consumer)."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.responses import Response
from logbook_common.broker import BrokerSupervisor
from logbook_common.logging import configure_logging
from logbook_common.worker import boot_worker, shutdown_worker

from transcription.handler import PROVIDER, make_handler
from transcription.metrics import metrics_payload
from transcription.settings import get_settings

logger = logging.getLogger("transcription")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    app.state.settings = settings

    supervisor = await boot_worker(
        service_name=settings.service_name,
        rabbitmq_url=settings.rabbitmq_url,
        handler_factory=lambda topology: make_handler(topology, settings),
    )
    app.state.broker_supervisor = supervisor
    app.state.broker = supervisor.topology
    logger.info(
        "%s_ready transport=rabbitmq provider=%s api_key_set=%s connected=%s",
        settings.service_name,
        PROVIDER,
        bool(settings.routerai_api_key),
        supervisor.connected,
    )
    yield
    await shutdown_worker(supervisor)


app = FastAPI(title="LOGBOOK transcription", version="0.1.0", lifespan=lifespan)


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
    api_key_set = bool(settings.routerai_api_key)
    ready = connected and api_key_set
    return {
        "status": "ok" if ready else "degraded",
        "service": settings.service_name,
        "rabbitmq": connected,
        "provider": PROVIDER,
        "routerai_configured": api_key_set,
        "transport": "rabbitmq",
    }


@app.get("/metrics")
async def metrics() -> Response:
    """Prometheus metrics for transcription stages."""
    payload, content_type = metrics_payload()
    return Response(content=payload, media_type=content_type)
