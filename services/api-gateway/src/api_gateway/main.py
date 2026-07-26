"""API Gateway FastAPI application.

External clients use HTTP. Domain API is proxied to core-api.
Downstream workers are reached only via RabbitMQ (core-api outbox).
Public HTTP command enqueue was removed — it had no authentication.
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
from logbook_common.broker import BrokerSupervisor
from logbook_common.cors import resolve_cors_origins
from logbook_common.logging import configure_logging
from logbook_common.messaging import BrokerTopology
from starlette.responses import StreamingResponse

from api_gateway.settings import Settings, get_settings

logger = logging.getLogger("api-gateway")

_SSE_PATH = "events/stream"
_DEFAULT_CORS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    app.state.settings = settings
    app.state.redis = redis.from_url(settings.redis_url, decode_responses=True)
    app.state.http = httpx.AsyncClient(
        base_url=settings.core_api_url.rstrip("/"),
        # Large multipart audio uploads need a long write/read window.
        timeout=httpx.Timeout(300.0, connect=10.0),
        follow_redirects=False,
    )
    app.state.sse_http = httpx.AsyncClient(
        base_url=settings.core_api_url.rstrip("/"),
        timeout=httpx.Timeout(None, connect=10.0),
        follow_redirects=False,
    )

    async def _on_ready(topology: BrokerTopology) -> None:
        app.state.broker = topology
        logger.info("rabbitmq_ready")

    supervisor = BrokerSupervisor(
        settings.rabbitmq_url,
        on_ready=_on_ready,
        prefetch_count=1,
    )
    app.state.broker_supervisor = supervisor
    app.state.broker = None
    await supervisor.start()

    logger.info("gateway_ready")
    yield

    await supervisor.stop()
    await app.state.http.aclose()
    await app.state.sse_http.aclose()
    await app.state.redis.aclose()


def create_app() -> FastAPI:
    """Build the gateway app with CORS from settings."""
    settings = get_settings()
    application = FastAPI(
        title="LOGBOOK API Gateway",
        version="0.1.0",
        lifespan=lifespan,
    )
    origins = resolve_cors_origins(settings.cors_origins, defaults=_DEFAULT_CORS)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    return application


app = create_app()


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

    supervisor: BrokerSupervisor | None = getattr(
        app.state,
        "broker_supervisor",
        None,
    )
    rabbit_ok = supervisor.connected if supervisor is not None else False
    healthy = redis_ok and rabbit_ok and core_ok
    return {
        "status": "ok" if healthy else "degraded",
        "service": settings.service_name,
        "redis": redis_ok,
        "rabbitmq": rabbit_ok,
        "core_api": core_ok,
        "transport": "rabbitmq",
    }


@app.get("/api/v1/status")
async def api_status() -> dict[str, Any]:
    """Public stub status endpoint (gateway-local)."""
    return {
        "service": "api-gateway",
        "message": "LOGBOOK gateway — domain via core-api, workers via RabbitMQ",
    }


def _proxy_headers(request: Request) -> dict[str, str]:
    return {
        key: value
        for key, value in request.headers.items()
        if key.lower()
        not in {"host", "content-length", "transfer-encoding", "connection"}
    }


def _copy_upstream_headers(upstream: httpx.Response) -> dict[str, str]:
    excluded = {
        "content-encoding",
        "content-length",
        "content-type",
        "transfer-encoding",
        "connection",
        "set-cookie",
    }
    return {
        key: value
        for key, value in upstream.headers.items()
        if key.lower() not in excluded
    }


def _attach_set_cookies(response: Response, upstream: httpx.Response) -> None:
    """Forward all Set-Cookie headers (httpx may return several)."""
    for cookie in upstream.headers.get_list("set-cookie"):
        response.headers.append("set-cookie", cookie)


async def _proxy_sse(path: str, request: Request) -> Response | StreamingResponse:
    """Stream SSE from core-api chunk-by-chunk (no full-body buffer)."""
    client: httpx.AsyncClient = app.state.sse_http
    query = request.url.query
    url = f"/api/v1/{path}"
    if query:
        url = f"{url}?{query}"

    headers = _proxy_headers(request)
    try:
        upstream = await client.send(
            client.build_request("GET", url, headers=headers),
            stream=True,
        )
    except httpx.RequestError as exc:
        logger.exception("core_api_sse_proxy_failed")
        raise HTTPException(status_code=502, detail="core-api unavailable") from exc

    response_headers = _copy_upstream_headers(upstream)
    response_headers.setdefault("Cache-Control", "no-cache")
    response_headers.setdefault("X-Accel-Buffering", "no")

    if upstream.status_code != 200:
        body = await upstream.aread()
        await upstream.aclose()
        response = Response(
            content=body,
            status_code=upstream.status_code,
            headers=response_headers,
            media_type=upstream.headers.get("content-type"),
        )
        _attach_set_cookies(response, upstream)
        return response

    async def _stream() -> AsyncIterator[bytes]:
        try:
            async for chunk in upstream.aiter_bytes():
                yield chunk
        finally:
            await upstream.aclose()

    streamed = StreamingResponse(
        _stream(),
        status_code=upstream.status_code,
        headers=response_headers,
        media_type=upstream.headers.get("content-type", "text/event-stream"),
    )
    _attach_set_cookies(streamed, upstream)
    return streamed


@app.api_route(
    "/api/v1/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
)
async def proxy_core_api(path: str, request: Request) -> Response:
    """Proxy domain API requests to core-api."""
    full_path = f"/api/v1/{path}"
    if full_path == "/api/v1/status":
        raise HTTPException(status_code=404, detail="Not found")

    if path == _SSE_PATH and request.method == "GET":
        return await _proxy_sse(path, request)

    client: httpx.AsyncClient = app.state.http
    query = request.url.query
    url = full_path if not query else f"{full_path}?{query}"
    body = await request.body()
    headers = _proxy_headers(request)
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

    response = Response(
        content=upstream.content,
        status_code=upstream.status_code,
        headers=_copy_upstream_headers(upstream),
        media_type=upstream.headers.get("content-type"),
    )
    _attach_set_cookies(response, upstream)
    return response
