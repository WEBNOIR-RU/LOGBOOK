"""System health, broker (RabbitMQ) and outbox metrics."""

from __future__ import annotations

import asyncio
import time
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from admin_api.db import get_db
from admin_api.deps import get_current_admin
from admin_api.metrics_history import push_sample
from admin_api.models import User
from admin_api.schemas import (
    BrokerQueueStats,
    BrokerStats,
    DatabaseMetrics,
    HostMetrics,
    OutboxStats,
    ResourceHistoryPoint,
    ServiceHealth,
    SystemDashboardResponse,
)
from admin_api.settings import Settings, get_settings

router = APIRouter(prefix="/system", tags=["system"])

_SERVICE_PROBES: list[tuple[str, str, str]] = [
    ("core-api", "http://core-api:8000/health", "domain"),
    ("api-gateway", "http://api-gateway:8000/health", "edge"),
    ("admin-api", "http://127.0.0.1:8000/health", "edge"),
    ("transcription", "http://transcription:8000/health", "worker"),
    ("llm", "http://llm:8000/health", "worker"),
    ("telegram-bot", "http://telegram-bot:8000/health", "worker"),
    ("notifications", "http://notifications:8000/health", "worker"),
]


async def _probe_http(name: str, url: str, kind: str) -> ServiceHealth:
    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            res = await client.get(url)
            latency = int((time.perf_counter() - started) * 1000)
            ok = res.status_code < 500
            detail = None
            try:
                body = res.json()
                if isinstance(body, dict):
                    detail = str(body.get("status") or body.get("service") or "")
            except Exception:  # noqa: BLE001
                detail = res.text[:120] if res.text else None
            return ServiceHealth(
                name=name,
                kind=kind,
                status="up" if ok else "down",
                latency_ms=latency,
                detail=detail,
            )
    except Exception as exc:  # noqa: BLE001
        latency = int((time.perf_counter() - started) * 1000)
        return ServiceHealth(
            name=name,
            kind=kind,
            status="down",
            latency_ms=latency,
            detail=str(exc)[:160],
        )


async def _fetch_broker(settings: Settings) -> BrokerStats:
    base = settings.rabbitmq_management_url.rstrip("/")
    auth = (settings.rabbitmq_user, settings.rabbitmq_password)
    try:
        async with httpx.AsyncClient(timeout=3.0, auth=auth) as client:
            overview_res = await client.get(f"{base}/api/overview")
            queues_res = await client.get(f"{base}/api/queues")
            nodes_res = await client.get(f"{base}/api/nodes")
            if overview_res.status_code >= 400:
                return BrokerStats(
                    status="down",
                    detail=f"management HTTP {overview_res.status_code}",
                )
            overview: dict[str, Any] = overview_res.json()
            queues_raw: list[dict[str, Any]] = (
                queues_res.json() if queues_res.status_code < 400 else []
            )
            nodes_raw: list[dict[str, Any]] = (
                nodes_res.json() if nodes_res.status_code < 400 else []
            )
            queue_stats: list[BrokerQueueStats] = []
            for q in queues_raw:
                msg_stats = q.get("message_stats") or {}
                queue_stats.append(
                    BrokerQueueStats(
                        name=str(q.get("name") or ""),
                        vhost=str(q.get("vhost") or "/"),
                        messages=int(q.get("messages") or 0),
                        messages_ready=int(q.get("messages_ready") or 0),
                        messages_unacked=int(q.get("messages_unacknowledged") or 0),
                        consumers=int(q.get("consumers") or 0),
                        publish_rate=float(
                            ((msg_stats.get("publish_details") or {}).get("rate")) or 0,
                        ),
                        deliver_rate=float(
                            ((msg_stats.get("deliver_get_details") or {}).get("rate"))
                            or 0,
                        ),
                    ),
                )
            queue_stats.sort(key=lambda x: x.messages, reverse=True)
            obj = overview.get("object_totals") or {}
            msg = overview.get("queue_totals") or {}
            msg_stats = overview.get("message_stats") or {}

            mem_used = 0.0
            mem_limit = 0.0
            proc_used = 0
            proc_total = 0
            disk_free: float | None = None
            if nodes_raw:
                node = nodes_raw[0]
                mem_used = float(node.get("mem_used") or 0) / (1024 * 1024)
                mem_limit = float(node.get("mem_limit") or 0) / (1024 * 1024)
                proc_used = int(node.get("proc_used") or 0)
                proc_total = int(node.get("proc_total") or 0)
                if node.get("disk_free") is not None:
                    disk_free = float(node["disk_free"]) / (1024 * 1024)

            mem_percent = (mem_used / mem_limit * 100.0) if mem_limit > 0 else 0.0

            return BrokerStats(
                status="up",
                rabbitmq_version=str(
                    (overview.get("rabbitmq_version") or overview.get("version") or ""),
                )
                or None,
                publish_rate=float(
                    ((msg_stats.get("publish_details") or {}).get("rate")) or 0,
                ),
                deliver_rate=float(
                    ((msg_stats.get("deliver_get_details") or {}).get("rate")) or 0,
                ),
                ack_rate=float(((msg_stats.get("ack_details") or {}).get("rate")) or 0),
                connections=int(obj.get("connections") or 0),
                channels=int(obj.get("channels") or 0),
                exchanges=int(obj.get("exchanges") or 0),
                queues=int(obj.get("queues") or 0),
                consumers=int(obj.get("consumers") or 0),
                messages_ready=int(msg.get("messages_ready") or 0),
                messages_unacked=int(msg.get("messages_unacknowledged") or 0),
                messages_total=int(msg.get("messages") or 0),
                mem_used_mb=round(mem_used, 1),
                mem_limit_mb=round(mem_limit, 1),
                mem_percent=round(mem_percent, 2),
                proc_used=proc_used,
                proc_total=proc_total,
                disk_free_mb=round(disk_free, 1) if disk_free is not None else None,
                queues_detail=queue_stats[:40],
            )
    except Exception as exc:  # noqa: BLE001
        return BrokerStats(status="down", detail=str(exc)[:200])


def _host_metrics() -> HostMetrics:
    import psutil

    # First call may return 0.0; a short interval improves accuracy.
    cpu = float(psutil.cpu_percent(interval=0.15))
    vm = psutil.virtual_memory()
    load: float | None = None
    try:
        load = float(psutil.getloadavg()[0])
    except (AttributeError, OSError):
        load = None
    return HostMetrics(
        cpu_percent=cpu,
        ram_percent=float(vm.percent),
        ram_used_mb=float(vm.used) / (1024 * 1024),
        ram_total_mb=float(vm.total) / (1024 * 1024),
        load_avg_1m=load,
    )


async def _database_metrics(db: AsyncSession) -> DatabaseMetrics:
    try:
        size_row = (
            await db.execute(text("SELECT pg_database_size(current_database())"))
        ).scalar_one()
        size_bytes = int(size_row)
        conn_row = (
            await db.execute(text("SELECT COUNT(*) FROM pg_stat_activity"))
        ).scalar_one()
        active_row = (
            await db.execute(
                text(
                    """
                    SELECT COUNT(*) FROM pg_stat_activity
                    WHERE state = 'active' AND pid <> pg_backend_pid()
                    """,
                ),
            )
        ).scalar_one()
        hit_row = (
            await db.execute(
                text(
                    """
                    SELECT
                      CASE WHEN (blks_hit + blks_read) = 0 THEN NULL
                      ELSE ROUND(blks_hit::numeric / (blks_hit + blks_read) * 100, 2)
                      END
                    FROM pg_stat_database
                    WHERE datname = current_database()
                    """,
                ),
            )
        ).scalar_one_or_none()
        deadlocks = (
            await db.execute(
                text(
                    """
                    SELECT deadlocks FROM pg_stat_database
                    WHERE datname = current_database()
                    """,
                ),
            )
        ).scalar_one_or_none()
        return DatabaseMetrics(
            size_bytes=size_bytes,
            size_mb=round(size_bytes / (1024 * 1024), 2),
            connections=int(conn_row),
            active_queries=int(active_row),
            cache_hit_ratio=float(hit_row) if hit_row is not None else None,
            deadlocks=int(deadlocks) if deadlocks is not None else None,
        )
    except Exception:  # noqa: BLE001
        return DatabaseMetrics()


async def _outbox_stats(db: AsyncSession) -> OutboxStats:
    try:
        rows = (
            await db.execute(
                text(
                    """
                    SELECT status, COUNT(*)::int AS c
                    FROM outbox_messages
                    GROUP BY status
                    """,
                ),
            )
        ).all()
        by_status = {str(r[0]): int(r[1]) for r in rows}
        return OutboxStats(
            pending=by_status.get("pending", 0),
            published=by_status.get("published", 0),
            failed=by_status.get("failed", 0),
            total=sum(by_status.values()),
            by_status=by_status,
        )
    except Exception:  # noqa: BLE001
        return OutboxStats()


async def _probe_redis(redis_url: str) -> ServiceHealth:
    try:
        host_port = redis_url.replace("redis://", "").split("/")[0]
        host, _, port_s = host_port.partition(":")
        port = int(port_s or "6379")
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(host or "redis", port),
            timeout=2.0,
        )
        writer.write(b"*1\r\n$4\r\nPING\r\n")
        await writer.drain()
        raw = await asyncio.wait_for(reader.readline(), timeout=2.0)
        writer.close()
        await writer.wait_closed()
        ok = b"PONG" in raw
        return ServiceHealth(
            name="redis",
            kind="infra",
            status="up" if ok else "down",
            detail=raw.decode(errors="replace").strip()[:80],
        )
    except Exception as exc:  # noqa: BLE001
        return ServiceHealth(
            name="redis",
            kind="infra",
            status="down",
            detail=str(exc)[:160],
        )


@router.get("/dashboard", response_model=SystemDashboardResponse)
async def system_dashboard(
    db: Annotated[AsyncSession, Depends(get_db)],
    _admin: Annotated[User, Depends(get_current_admin)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> SystemDashboardResponse:
    """Service health, RabbitMQ broker metrics, and outbox backlog."""
    probes = await asyncio.gather(
        *[_probe_http(n, u, k) for n, u, k in _SERVICE_PROBES],
        _probe_redis(settings.redis_url),
    )
    services = list(probes)

    pg_ok = False
    try:
        await db.execute(text("SELECT 1"))
        pg_ok = True
        services.append(
            ServiceHealth(name="postgres", kind="infra", status="up", detail="ok"),
        )
    except Exception as exc:  # noqa: BLE001
        services.append(
            ServiceHealth(
                name="postgres",
                kind="infra",
                status="down",
                detail=str(exc)[:160],
            ),
        )

    broker, outbox, db_metrics = await asyncio.gather(
        _fetch_broker(settings),
        _outbox_stats(db),
        _database_metrics(db),
    )
    host = await asyncio.to_thread(_host_metrics)

    services.append(
        ServiceHealth(
            name="rabbitmq",
            kind="infra",
            status=broker.status,
            detail=broker.detail or broker.rabbitmq_version,
        ),
    )

    history_raw = push_sample(
        cpu_percent=host.cpu_percent,
        ram_percent=host.ram_percent,
        ram_used_mb=host.ram_used_mb,
        db_size_mb=db_metrics.size_mb,
        db_connections=db_metrics.connections,
        rmq_mem_percent=broker.mem_percent,
        rmq_messages=broker.messages_total,
        rmq_publish_rate=broker.publish_rate,
    )
    history = [ResourceHistoryPoint.model_validate(p) for p in history_raw]

    up = sum(1 for s in services if s.status == "up")
    return SystemDashboardResponse(
        services=services,
        broker=broker,
        outbox=outbox,
        host=host,
        database=db_metrics,
        history=history,
        postgres_ok=pg_ok,
        healthy_count=up,
        total_count=len(services),
    )
