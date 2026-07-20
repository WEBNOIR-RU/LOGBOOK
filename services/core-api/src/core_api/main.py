"""Core API FastAPI application."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from logbook_common.logging import configure_logging
from sqlalchemy import text

from core_api.api import auth as auth_routes
from core_api.api import calendar as calendar_routes
from core_api.api import folders as folder_routes
from core_api.api import profile as profile_routes
from core_api.api import vk_auth as vk_auth_routes
from core_api.api import workspaces as workspace_routes
from core_api.db import engine
from core_api.schemas import HealthResponse
from core_api.settings import get_settings

logger = logging.getLogger("core-api")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.service_name, settings.log_level)
    # Import models so metadata is registered for Alembic / mappers
    import core_api.models  # noqa: F401

    logger.info("core_api_ready")
    yield
    await engine.dispose()


app = FastAPI(title="LOGBOOK Core API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api/v1")
api.include_router(auth_routes.router)
api.include_router(vk_auth_routes.router)
api.include_router(profile_routes.router)
api.include_router(workspace_routes.router)
api.include_router(calendar_routes.router)
api.include_router(folder_routes.router)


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
