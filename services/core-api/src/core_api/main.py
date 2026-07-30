"""Core API FastAPI application."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from logbook_common.broker import BrokerSupervisor
from logbook_common.cors import resolve_cors_origins
from logbook_common.logging import configure_logging
from logbook_common.messaging import BrokerTopology, start_events_consumer
from sqlalchemy import text

from core_api.api import announcements as announcement_routes
from core_api.api import auth as auth_routes
from core_api.api import calendar as calendar_routes
from core_api.api import chat as chat_routes
from core_api.api import companies as company_routes
from core_api.api import events as event_routes
from core_api.api import folders as folder_routes
from core_api.api import notifications as notification_routes
from core_api.api import plans as plan_routes
from core_api.api import profile as profile_routes
from core_api.api import push as push_routes
from core_api.api import surveys as survey_routes
from core_api.api import telegram_auth as telegram_auth_routes
from core_api.api import vk_auth as vk_auth_routes
from core_api.api import workspaces as workspace_routes
from core_api.db import SessionLocal, engine
from core_api.events import make_platform_events_handler
from core_api.outbox import start_outbox_publisher
from core_api.realtime import close_redis
from core_api.schemas import HealthResponse
from core_api.services.broadcast import start_broadcast_worker
from core_api.settings import get_settings

logger = logging.getLogger("core-api")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    # Import models so metadata is registered for Alembic / mappers
    import core_api.models  # noqa: F401

    events_handler = make_platform_events_handler(SessionLocal)

    async def _on_ready(topology: BrokerTopology) -> None:
        app.state.broker = topology
        await start_events_consumer(topology, handler=events_handler)
        logger.info("rabbitmq_ready events_consumer=started")

    supervisor = BrokerSupervisor(
        settings.rabbitmq_url,
        on_ready=_on_ready,
        prefetch_count=1,
    )
    app.state.broker_supervisor = supervisor
    app.state.broker = None
    await supervisor.start()

    def _topology() -> BrokerTopology | None:
        return getattr(app.state, "broker", None)

    outbox_stop, outbox_task = await start_outbox_publisher(
        session_factory=SessionLocal,
        get_topology=_topology,
        poll_seconds=settings.outbox_poll_seconds,
    )
    app.state.outbox_stop = outbox_stop
    app.state.outbox_task = outbox_task

    broadcast_stop, broadcast_task = await start_broadcast_worker(
        SessionLocal,
        poll_seconds=settings.broadcast_poll_seconds,
        batch_size=settings.broadcast_batch_size,
    )
    app.state.broadcast_stop = broadcast_stop
    app.state.broadcast_task = broadcast_task

    logger.info("core_api_ready")
    yield

    outbox_stop.set()
    outbox_task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await outbox_task

    broadcast_stop.set()
    broadcast_task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await broadcast_task

    await supervisor.stop()
    await close_redis()
    await engine.dispose()


app = FastAPI(title="LOGBOOK Core API", version="0.1.0", lifespan=lifespan)
_cors_settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=resolve_cors_origins(
        _cors_settings.cors_origins,
        defaults=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:8080",
            "http://127.0.0.1:8080",
        ],
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api/v1")
api.include_router(auth_routes.router)
api.include_router(vk_auth_routes.router)
api.include_router(telegram_auth_routes.router)
api.include_router(profile_routes.router)
api.include_router(push_routes.router)
api.include_router(workspace_routes.router)
api.include_router(calendar_routes.router)
api.include_router(folder_routes.router)
api.include_router(chat_routes.router)
api.include_router(survey_routes.router)
api.include_router(notification_routes.router)
api.include_router(plan_routes.router)
api.include_router(announcement_routes.router)
api.include_router(company_routes.router)
api.include_router(event_routes.router)


@api.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    """Liveness and database connectivity probe."""
    settings = get_settings()
    db_ok = False
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception:  # noqa: BLE001
        logger.exception("database_ping_failed")

    return HealthResponse(
        status="ok" if db_ok else "degraded",
        service=settings.service_name,
        database=db_ok,
    )


@app.get("/health")
async def root_health() -> dict[str, Any]:
    """Container HEALTHCHECK endpoint (no /api prefix)."""
    payload = await health()
    return payload.model_dump()


app.include_router(api)
