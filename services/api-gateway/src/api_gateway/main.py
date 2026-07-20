"""API Gateway FastAPI application.

External clients use HTTP. Domain API is proxied to core-api.
Downstream workers are reached only via RabbitMQ.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import httpx
import redis.asyncio as redis
from fastapi import FastAPI, HTTPException, Request, Response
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

# Paths handled locally (not proxied to core-api)
_LOCAL_API_PREFIXES = ("/api/v1/commands/",)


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
    app.state.http = httpx.AsyncClient(
        base_url=settings.core_api_url.rstrip("/"),
        timeout=httpx.Timeout(60.0),
        follow_redirects=False,
    )

    try:
        topology = await connect_broker(settings.rabbitmq_url)
        app.state.broker = topology
        logger.info("rabbitmq_ready")
    except Exception:  # noqa: BLE001 — stub boot should not crash hard
        logger.exception("rabbitmq_unavailable")
        app.state.broker = None

    logger.info("gateway_ready")
    yield

    await app.state.http.aclose()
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

    core_ok = False
    try:
        resp = await app.state.http.get("/health")
        core_ok = resp.status_code == 200
    except Exception:  # noqa: BLE001
        logger.exception("core_api_ping_failed")

    healthy = redis_ok and app.state.broker is not None and core_ok
    return {
        "status": "ok" if healthy else "degraded",
        "service": settings.service_name,
        "redis": redis_ok,
        "rabbitmq": app.state.broker is not None,
        "core_api": core_ok,
        "transport": "rabbitmq",
    }


@app.get("/api/v1/status")
async def api_status() -> dict[str, Any]:
    """Public stub status endpoint (gateway-local)."""
    return {
        "service": "api-gateway",
        "message": "LOGBOOK gateway — domain via core-api, workers via RabbitMQ",
        "workers": sorted(SERVICE_QUEUES),
        "core_api": app.state.settings.core_api_url,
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


@app.api_route(
    "/api/v1/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
)
async def proxy_core_api(path: str, request: Request) -> Response:
    """Proxy domain API requests to core-api."""
    full_path = f"/api/v1/{path}"
    if full_path.startswith(_LOCAL_API_PREFIXES) or full_path == "/api/v1/status":
        raise HTTPException(status_code=404, detail="Not found")

    client: httpx.AsyncClient = app.state.http
    query = request.url.query
    url = full_path if not query else f"{full_path}?{query}"
    body = await request.body()
    headers = {
        key: value
        for key, value in request.headers.items()
        if key.lower() not in {"host", "content-length", "transfer-encoding"}
    }
    try:
        upstream = await client.request(
            request.method,
            url,
            content=body,
            headers=headers,
        )
    except httpx.RequestError as exc:
        logger.exception("core_api_proxy_failed")
        raise HTTPException(status_code=502, detail="core-api unavailable") from exc

    excluded = {"content-encoding", "content-length", "transfer-encoding", "connection"}
    response_headers = {
        key: value
        for key, value in upstream.headers.items()
        if key.lower() not in excluded
    }
    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        headers=response_headers,
        media_type=upstream.headers.get("content-type"),
    )
