"""Contact API + public plans proxy for the marketing landing."""

from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request
from datetime import UTC, datetime
from typing import Annotated, Any

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from server.email_renderer import BusinessRequestEmailData
from server.smtp_client import (
    BUSINESS_INBOX,
    SmtpNotConfiguredError,
    send_business_request_email,
    smtp_configured,
)

load_dotenv()
load_dotenv("server/.env")

logger = logging.getLogger("landing-contact")

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "https://log-book.tech,http://127.0.0.1:5175,http://localhost:5175",
    ).split(",")
    if origin.strip()
]

CORE_API_URL = os.getenv("CORE_API_URL", "http://core-api:8000").rstrip("/")

app = FastAPI(title="Logbook landing contact API", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


class BusinessRequestBody(BaseModel):
    """Incoming business request from the landing form."""

    email: str | None = None
    phone: str | None = None
    message: Annotated[str, Field(min_length=1, max_length=5000)]
    website: str = Field(default="", max_length=200)

    @field_validator("email", "phone", mode="before")
    @classmethod
    def normalize_optional(cls, value: object) -> str | None:
        if value is None:
            return None
        text = str(value).strip()
        return text or None

    @field_validator("message")
    @classmethod
    def normalize_message(cls, value: str) -> str:
        text = value.strip()
        if not text:
            msg = "Message is required"
            raise ValueError(msg)
        return text


@app.get("/health")
def health() -> dict[str, object]:
    """Health check for process managers."""
    return {
        "status": "ok",
        "smtp_configured": smtp_configured(),
        "business_inbox": BUSINESS_INBOX,
    }


@app.get("/api/plans")
def list_plans() -> dict[str, Any]:
    """Proxy public plans from core-api for the landing pricing section."""
    url = f"{CORE_API_URL}/api/v1/plans"
    request = urllib.request.Request(
        url,
        headers={"Accept": "application/json"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        logger.warning("plans_upstream_http status=%s", exc.code)
        raise HTTPException(
            status_code=502,
            detail="Не удалось загрузить тарифы",
        ) from exc
    except Exception as exc:
        logger.warning("plans_upstream_failed error=%s", exc)
        raise HTTPException(
            status_code=502,
            detail="Не удалось загрузить тарифы",
        ) from exc

    if not isinstance(payload, dict) or "items" not in payload:
        raise HTTPException(status_code=502, detail="Некорректный ответ тарифов")
    return payload


@app.post("/api/business-request")
def create_business_request(body: BusinessRequestBody) -> dict[str, bool]:
    """Accept a business request and email it to the configured inbox."""
    if body.website.strip():
        return {"ok": True}

    if not body.email and not body.phone:
        raise HTTPException(status_code=422, detail="Email or phone is required")

    payload = BusinessRequestEmailData(
        email=body.email,
        phone=body.phone,
        message=body.message,
        submitted_at=datetime.now(tz=UTC),
    )

    try:
        send_business_request_email(payload)
    except SmtpNotConfiguredError as exc:
        raise HTTPException(
            status_code=503,
            detail="Почтовый сервер не настроен",
        ) from exc
    except Exception as exc:
        logger.exception("business_request_email_failed")
        raise HTTPException(
            status_code=502,
            detail="Не удалось отправить письмо",
        ) from exc

    return {"ok": True}
