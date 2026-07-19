"""API Gateway FastAPI application.

External clients use HTTP. Downstream workers are reached only via RabbitMQ.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import redis.asyncio as redis
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from logbook_common.logging import configure_logging
from logbook_common.messaging import (
    SERVICE_QUEUES,
    BrokerTopology,
    connect_broker,
    publish_command,
)
from pydantic import BaseModel, Field

from api_gateway.settings import Settings, get_settings

logger = logging.getLogger("api-gateway")


class CommandRequest(BaseModel):
    """HTTP payload that becomes a broker command."""

    action: str = Field(min_length=1, max_length=128)
    payload: dict[str, Any] = Field(default_factory=dict)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    app.state.settings = settings
    app.state.redis = redis.from_url(settings.redis_url, decode_responses=True)

    try:
        topology = await connect_broker(settings.rabbitmq_url)
        app.state.broker = topology
        logger.info("rabbitmq_ready")
    except Exception:  # noqa: BLE001 — stub boot should not crash hard
        logger.exception("rabbitmq_unavailable")
        app.state.broker = None

    logger.info("gateway_ready")
    yield

    await app.state.redis.aclose()
    broker: BrokerTopology | None = getattr(app.state, "broker", None)
    if broker is not None:
        await broker.connection.close()


app = FastAPI(title="LOGBOOK API Gateway", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict[str, Any]:
    """Liveness and dependency probe."""
    settings: Settings = app.state.settings
    redis_ok = False
    try:
        redis_ok = (await app.state.redis.ping()) is True
    except Exception:  # noqa: BLE001
        logger.exception("redis_ping_failed")

    return {
        "status": "ok" if redis_ok and app.state.broker is not None else "degraded",
        "service": settings.service_name,
        "redis": redis_ok,
        "rabbitmq": app.state.broker is not None,
        "transport": "rabbitmq",
    }


@app.get("/api/v1/status")
async def api_status() -> dict[str, Any]:
    """Public stub status endpoint."""
    return {
        "service": "api-gateway",
        "message": "LOGBOOK gateway — workers via RabbitMQ only",
        "workers": sorted(SERVICE_QUEUES),
    }


@app.post("/api/v1/commands/{service_name}")
async def enqueue_command(
    service_name: str,
    body: CommandRequest,
) -> dict[str, Any]:
    """Accept an HTTP command and publish it to the worker via the broker."""
    if service_name not in SERVICE_QUEUES:
        raise HTTPException(status_code=404, detail=f"Unknown worker: {service_name}")

    broker: BrokerTopology | None = app.state.broker
    if broker is None:
        raise HTTPException(status_code=503, detail="RabbitMQ unavailable")

    envelope = await publish_command(
        broker,
        routing_key=f"{service_name}.{body.action}",
        action=body.action,
        payload=body.payload,
        source="api-gateway",
    )
    return {
        "status": "queued",
        "service": service_name,
        "routing_key": f"{service_name}.{body.action}",
        "command": envelope,
    }
