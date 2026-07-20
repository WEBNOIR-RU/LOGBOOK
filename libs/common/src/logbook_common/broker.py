"""Background broker connection supervisor with automatic reconnect."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from logbook_common.messaging import BrokerTopology, connect_broker

logger = logging.getLogger("logbook.broker")

OnReady = Callable[[BrokerTopology], Awaitable[None]]


class BrokerSupervisor:
    """Keep a RabbitMQ connection alive across outages.

    On each successful connect, ``on_ready`` is awaited (declare consumers,
    store topology on app.state, etc.). If the connection drops, reconnects
    with exponential backoff and calls ``on_ready`` again.
    """

    def __init__(
        self,
        rabbitmq_url: str,
        *,
        on_ready: OnReady,
        prefetch_count: int = 1,
        connect_attempts: int = 3,
        min_backoff: float = 2.0,
        max_backoff: float = 30.0,
        poll_seconds: float = 5.0,
    ) -> None:
        self._url = rabbitmq_url
        self._on_ready = on_ready
        self._prefetch_count = prefetch_count
        self._connect_attempts = connect_attempts
        self._min_backoff = min_backoff
        self._max_backoff = max_backoff
        self._poll_seconds = poll_seconds
        self._topology: BrokerTopology | None = None
        self._task: asyncio.Task[None] | None = None
        self._stop = asyncio.Event()

    @property
    def topology(self) -> BrokerTopology | None:
        """Current topology if connected."""
        topo = self._topology
        if topo is None:
            return None
        if topo.connection.is_closed:
            return None
        return topo

    @property
    def connected(self) -> bool:
        """Whether a live broker topology is available."""
        return self.topology is not None

    async def start(self) -> None:
        """Start the reconnect loop (non-blocking)."""
        if self._task is not None and not self._task.done():
            return
        self._stop.clear()
        self._task = asyncio.create_task(self._run(), name="broker-supervisor")

    async def stop(self) -> None:
        """Stop the loop and close the connection."""
        self._stop.set()
        if self._task is not None:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None
        await self._close_topology()

    async def _close_topology(self) -> None:
        topo = self._topology
        self._topology = None
        if topo is None:
            return
        try:
            await topo.connection.close()
        except Exception:  # noqa: BLE001
            logger.exception("broker_close_failed")

    async def _run(self) -> None:
        backoff = self._min_backoff
        while not self._stop.is_set():
            try:
                if self.topology is None:
                    await self._close_topology()
                    topology = await connect_broker(
                        self._url,
                        attempts=self._connect_attempts,
                        delay_seconds=backoff,
                        prefetch_count=self._prefetch_count,
                    )
                    self._topology = topology
                    await self._on_ready(topology)
                    logger.info("broker_supervisor_ready")
                    backoff = self._min_backoff
                await asyncio.wait_for(self._stop.wait(), timeout=self._poll_seconds)
            except TimeoutError:
                continue
            except asyncio.CancelledError:
                raise
            except Exception:  # noqa: BLE001
                logger.exception("broker_supervisor_reconnect")
                await self._close_topology()
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, self._max_backoff)

    def snapshot(self) -> dict[str, Any]:
        """Health snapshot for /health endpoints."""
        return {
            "rabbitmq": self.connected,
            "supervisor": self._task is not None and not self._task.done(),
        }
