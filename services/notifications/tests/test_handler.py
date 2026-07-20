"""Tests for notifications worker deliver handler."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest

from notifications.handler import make_handler
from notifications.settings import Settings


@pytest.mark.asyncio
async def test_deliver_publishes_done() -> None:
    topology = MagicMock()
    settings = Settings(service_name="notifications")
    handle = make_handler(topology, settings)

    with pytest.MonkeyPatch.context() as mp:
        done = AsyncMock()
        mp.setattr(
            "notifications.handler.publish_action_done",
            done,
        )
        mp.setattr(
            "notifications.handler.publish_action_failed",
            AsyncMock(),
        )
        message = SimpleNamespace(routing_key="notifications.deliver")
        await handle(
            {
                "action": "deliver",
                "correlation_id": "c1",
                "payload": {
                    "notification_id": 1,
                    "user_id": 2,
                    "kind": "folder_invite",
                },
            },
            message,  # type: ignore[arg-type]
        )
        assert done.await_count == 1
        kwargs: dict[str, Any] = done.await_args.kwargs
        assert kwargs["action"] == "deliver"
        assert kwargs["payload"]["ok"] is True


@pytest.mark.asyncio
async def test_unknown_action_fails() -> None:
    topology = MagicMock()
    settings = Settings(service_name="notifications")
    handle = make_handler(topology, settings)

    with pytest.MonkeyPatch.context() as mp:
        failed = AsyncMock()
        mp.setattr(
            "notifications.handler.publish_action_done",
            AsyncMock(),
        )
        mp.setattr(
            "notifications.handler.publish_action_failed",
            failed,
        )
        message = SimpleNamespace(routing_key="notifications.weird")
        await handle(
            {"action": "weird", "payload": {}},
            message,  # type: ignore[arg-type]
        )
        assert failed.await_count == 1
