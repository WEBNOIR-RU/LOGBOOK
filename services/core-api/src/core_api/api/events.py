"""Server-Sent Events stream for authenticated users."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends
from starlette.responses import StreamingResponse

from core_api.auth.deps import resolve_stream_user
from core_api.models import User
from core_api.realtime import get_redis, user_channel

logger = logging.getLogger(__name__)

router = APIRouter(tags=["events"])


@router.get("/events/stream")
async def event_stream(
    user: Annotated[User, Depends(resolve_stream_user)],
) -> StreamingResponse:
    """SSE stream of user-scoped realtime events.

    Auth hits Postgres once in a short-lived session (``resolve_stream_user``).
    The live stream listens only to Redis pub/sub for ``user:{id}`` — no DB
    polling and no open transaction while the client stays connected.
    """
    user_id = user.id

    async def _generate() -> AsyncIterator[str]:
        client = await get_redis()
        pubsub = client.pubsub()
        channel = user_channel(user_id)
        await pubsub.subscribe(channel)
        try:
            yield "event: connected\ndata: {}\n\n"
            while True:
                message = await pubsub.get_message(
                    ignore_subscribe_messages=True,
                    timeout=25.0,
                )
                if message is None:
                    yield ": keepalive\n\n"
                    continue
                if message.get("type") != "message":
                    continue
                data = message.get("data")
                if data is None:
                    continue
                if isinstance(data, bytes):
                    data = data.decode("utf-8")
                yield f"data: {data}\n\n"
                await asyncio.sleep(0)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            logger.exception("sse_stream_failed user_id=%s", user_id)
        finally:
            with contextlib.suppress(Exception):
                await pubsub.unsubscribe(channel)
                await pubsub.close()

    return StreamingResponse(
        _generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
