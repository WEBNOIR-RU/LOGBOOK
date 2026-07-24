"""llm FastAPI application (broker consumer + sync complete API)."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException
from logbook_common.broker import BrokerSupervisor
from logbook_common.logging import configure_logging
from logbook_common.worker import boot_worker, shutdown_worker
from pydantic import BaseModel, Field

from llm.deepseek import chat_completion
from llm.handler import PROVIDER, make_handler
from llm.settings import get_settings

logger = logging.getLogger("llm")


class CompleteRequest(BaseModel):
    """Sync chat completion request from core-api."""

    system_prompt: str = Field(min_length=1, max_length=100_000)
    user_content: str = Field(min_length=1, max_length=50_000)
    history: list[dict[str, str]] = Field(default_factory=list)


class CompleteResponse(BaseModel):
    """Assistant text from DeepSeek."""

    content: str
    provider: str
    model: str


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
        bool(settings.deepseek_api_key),
        supervisor.connected,
    )
    yield
    await shutdown_worker(supervisor)


app = FastAPI(title="LOGBOOK llm", version="0.1.0", lifespan=lifespan)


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
    api_key_set = bool(settings.deepseek_api_key)
    ready = connected and api_key_set
    return {
        "status": "ok" if ready else "degraded",
        "service": settings.service_name,
        "rabbitmq": connected,
        "provider": PROVIDER,
        "model": settings.deepseek_model,
        "deepseek_configured": api_key_set,
        "transport": "rabbitmq",
    }


@app.post("/v1/complete", response_model=CompleteResponse)
async def complete(body: CompleteRequest) -> CompleteResponse:
    """Synchronous chat completion for interactive UI chat."""
    settings = app.state.settings
    if not settings.deepseek_api_key:
        raise HTTPException(status_code=503, detail="DEEPSEEK_API_KEY is not set")
    try:
        content = await chat_completion(
            settings,
            system_prompt=body.system_prompt,
            user_content=body.user_content,
            history=body.history,
        )
    except httpx.HTTPStatusError as exc:
        detail = f"DeepSeek HTTP {exc.response.status_code}"
        status = 502 if exc.response.status_code >= 500 else 400
        raise HTTPException(status_code=status, detail=detail) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"DeepSeek unavailable: {exc}",
        ) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("complete_failed")
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return CompleteResponse(
        content=content,
        provider=PROVIDER,
        model=settings.deepseek_model,
    )
