"""httpx-based LogBook API client for Telegram bot."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

import httpx

logger = logging.getLogger("telegram_bot.api_client")

RETRY_STATUSES = {429, 500, 502, 503, 504}
MAX_RETRIES = 3
RETRY_DELAY = 2.0


class LogBookClient:
    """Async HTTP client for LogBook API via api-gateway."""

    def __init__(self, base_url: str, timeout: float = 30.0) -> None:
        self._base = base_url.rstrip("/")
        self._timeout = timeout
        self._client: httpx.AsyncClient | None = None

    async def _ensure_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(
                base_url=self._base,
                timeout=self._timeout,
            )
        return self._client

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    async def _post(
        self,
        path: str,
        json_body: dict[str, Any] | None = None,
        *,
        token: str | None = None,
    ) -> dict[str, Any] | None:
        """POST with retries. Returns parsed JSON or None."""
        client = await self._ensure_client()
        headers: dict[str, str] = {}
        if token:
            headers["Authorization"] = f"Bearer {token}"

        last_error: Exception | None = None
        for attempt in range(MAX_RETRIES):
            try:
                resp = await client.post(
                    path,
                    json=json_body,
                    headers=headers,
                )
                resp.raise_for_status()
                return resp.json()  # type: ignore[no-any-return]
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code in RETRY_STATUSES:
                    logger.warning(
                        "http_retry path=%s attempt=%d/%d status=%d",
                        path,
                        attempt + 1,
                        MAX_RETRIES,
                        exc.response.status_code,
                    )
                    last_error = exc
                    if attempt < MAX_RETRIES - 1:
                        import asyncio
                        await asyncio.sleep(RETRY_DELAY * (attempt + 1))
                    continue
                logger.error(
                    "http_error path=%s status=%d body=%s",
                    path,
                    exc.response.status_code,
                    exc.response.text[:300],
                )
                return None
            except httpx.RequestError as exc:
                logger.warning(
                    "request_error path=%s attempt=%d/%d: %s",
                    path,
                    attempt + 1,
                    MAX_RETRIES,
                    exc,
                )
                last_error = exc
                if attempt < MAX_RETRIES - 1:
                    import asyncio
                    await asyncio.sleep(RETRY_DELAY * (attempt + 1))
                continue

        logger.error("all_retries_failed path=%s error=%s", path, last_error)
        return None

    async def _get(
        self, path: str, *, token: str
    ) -> dict[str, Any] | list[dict[str, Any]] | None:
        """GET with retries. Returns parsed JSON or None."""
        client = await self._ensure_client()
        headers = {"Authorization": f"Bearer {token}"}

        for attempt in range(MAX_RETRIES):
            try:
                resp = await client.get(path, headers=headers)
                resp.raise_for_status()
                return resp.json()  # type: ignore[no-any-return]
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code in RETRY_STATUSES:
                    logger.warning(
                        "http_retry path=%s attempt=%d/%d status=%d",
                        path,
                        attempt + 1,
                        MAX_RETRIES,
                        exc.response.status_code,
                    )
                    if attempt < MAX_RETRIES - 1:
                        import asyncio
                        await asyncio.sleep(RETRY_DELAY * (attempt + 1))
                    continue
                logger.error(
                    "http_error path=%s status=%d body=%s",
                    path,
                    exc.response.status_code,
                    exc.response.text[:300],
                )
                return None
            except httpx.RequestError as exc:
                logger.warning(
                    "request_error path=%s attempt=%d/%d: %s",
                    path,
                    attempt + 1,
                    MAX_RETRIES,
                    exc,
                )
                if attempt < MAX_RETRIES - 1:
                    import asyncio
                    await asyncio.sleep(RETRY_DELAY * (attempt + 1))
                continue

        return None

    # -- Auth ----------------------------------------------------------------

    async def login(self, email: str, password: str) -> dict[str, Any] | None:
        """POST /api/v1/auth/login (JSON body). Returns token pair or None."""
        result = await self._post(
            "/api/v1/auth/login",
            json_body={"email": email, "password": password},
        )
        if result and result.get("access_token"):
            return result
        return None

    async def refresh_token(
        self, refresh_token: str
    ) -> dict[str, Any] | None:
        """POST /api/v1/auth/refresh."""
        result = await self._post(
            "/api/v1/auth/refresh",
            json_body={"refresh_token": refresh_token},
        )
        if result and result.get("access_token"):
            return result
        return None

    # -- User ----------------------------------------------------------------

    async def get_me(self, token: str) -> dict[str, Any] | None:
        """GET /api/v1/me — current user profile."""
        result = await self._get("/api/v1/me", token=token)
        if isinstance(result, dict):
            return result
        return None

    async def get_workspaces(self, token: str) -> list[dict[str, Any]]:
        """GET /api/v1/workspaces — list user workspaces."""
        result = await self._get("/api/v1/workspaces", token=token)
        if isinstance(result, list):
            return result
        return []

    # -- Documents -----------------------------------------------------------

    async def upload_document(
        self,
        token: str,
        ws_id: int,
        file_path: str,
        title: str,
        report_type_id: int = 1,
    ) -> dict[str, Any] | None:
        """POST /api/v1/workspaces/{ws_id}/documents (multipart/form-data)."""
        client = await self._ensure_client()
        headers = {"Authorization": f"Bearer {token}"}

        path = Path(file_path)
        filename = path.name

        try:
            resp = await client.post(
                f"/api/v1/workspaces/{ws_id}/documents",
                data={
                    "title": title,
                    "report_type_id": str(report_type_id),
                },
                files={"audio": (filename, path.read_bytes(), "audio/ogg")},
                headers=headers,
                timeout=120.0,
            )
            resp.raise_for_status()
            return resp.json()  # type: ignore[no-any-return]
        except httpx.HTTPStatusError as exc:
            try:
                return {"status": exc.response.status_code, "body": exc.response.json()}
            except Exception:
                return {"status": exc.response.status_code, "body": exc.response.text}
        except Exception as exc:
            logger.exception("upload_failed")
            return {"status": 0, "body": str(exc)}

    async def get_document(
        self, token: str, doc_id: int
    ) -> dict[str, Any] | None:
        """GET /api/v1/documents/{doc_id}."""
        result = await self._get(f"/api/v1/documents/{doc_id}", token=token)
        if isinstance(result, dict):
            return result
        return None

    async def list_documents(
        self, token: str, ws_id: int, limit: int = 50
    ) -> list[dict[str, Any]]:
        """GET /api/v1/workspaces/{ws_id}/documents."""
        result = await self._get(
            f"/api/v1/workspaces/{ws_id}/documents?limit={limit}",
            token=token,
        )
        if isinstance(result, list):
            return result
        return []
