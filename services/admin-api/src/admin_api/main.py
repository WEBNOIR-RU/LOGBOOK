"""Admin API FastAPI application."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from logbook_common.cors import resolve_cors_origins
from logbook_common.logging import configure_logging
from sqlalchemy import text

from admin_api.api import analytics as analytics_routes
from admin_api.api import announcements as announcement_routes
from admin_api.api import audit as audit_routes
from admin_api.api import auth as auth_routes
from admin_api.api import backups as backups_routes
from admin_api.api import database as database_routes
from admin_api.api import feedback as feedback_routes
from admin_api.api import plans as plans_routes
from admin_api.api import queries as queries_routes
from admin_api.api import sql as sql_routes
from admin_api.api import system as system_routes
from admin_api.api import users as users_routes
from admin_api.backup_store import load_settings, run_backup, should_run_now
from admin_api.bootstrap import bootstrap_admin_emails
from admin_api.db import SessionLocal, engine
from admin_api.schemas import HealthResponse
from admin_api.settings import get_settings

logger = logging.getLogger("admin-api")


async def _backup_scheduler(stop: asyncio.Event) -> None:
    """Poll every 30s and run scheduled backups when due."""
    while not stop.is_set():
        try:
            settings = get_settings()
            root = Path(settings.backup_dir)
            cfg = load_settings(root)
            if should_run_now(cfg):
                logger.info("scheduled_backup_start")
                media = Path(settings.media_root) if settings.media_root else None
                await run_backup(
                    root=root,
                    database_url=settings.database_url,
                    media_root=media,
                )
                logger.info("scheduled_backup_done")
        except Exception:  # noqa: BLE001
            logger.exception("scheduled_backup_failed")
        try:
            await asyncio.wait_for(stop.wait(), timeout=30.0)
        except TimeoutError:
            continue


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    await bootstrap_admin_emails(
        SessionLocal,
        settings.admin_email_list,
        password=settings.admin_password,
    )
    stop = asyncio.Event()
    task = asyncio.create_task(_backup_scheduler(stop), name="backup-scheduler")
    logger.info("admin_api_ready")
    yield
    stop.set()
    await task
    await engine.dispose()


app = FastAPI(title="LOGBOOK Admin API", version="0.1.0", lifespan=lifespan)
_cors_settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=resolve_cors_origins(
        _cors_settings.cors_origins,
        defaults=[
            "http://localhost:5174",
            "http://127.0.0.1:5174",
            "http://localhost:8089",
            "http://127.0.0.1:8089",
        ],
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api/v1/admin")
api.include_router(auth_routes.router)
api.include_router(users_routes.router)
api.include_router(plans_routes.router)
api.include_router(announcement_routes.router)
api.include_router(analytics_routes.router)
api.include_router(feedback_routes.router)
api.include_router(system_routes.router)
api.include_router(database_routes.router)
api.include_router(sql_routes.router)
api.include_router(queries_routes.router)
api.include_router(audit_routes.router)
api.include_router(backups_routes.router)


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
