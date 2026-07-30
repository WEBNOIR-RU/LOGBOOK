"""Pydantic request/response schemas for admin-api."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field


class HealthResponse(BaseModel):
    """Liveness payload."""

    status: str
    service: str
    database: bool


class LoginRequest(BaseModel):
    """Admin login body."""

    email: EmailStr
    password: str = Field(min_length=1)


class RefreshRequest(BaseModel):
    """Refresh token body (optional when HttpOnly cookie is present)."""

    refresh_token: str | None = None


class LogoutRequest(BaseModel):
    """Logout body."""

    refresh_token: str | None = None


class TokenPair(BaseModel):
    """Access + refresh tokens."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    session_id: int


class MeResponse(BaseModel):
    """Current admin profile."""

    id: int
    email: str
    login: str
    name: str | None
    surname: str | None
    is_platform_admin: bool


class UserListItem(BaseModel):
    """User row in admin list."""

    id: int
    login: str
    email: str
    name: str | None
    surname: str | None
    is_active: bool
    is_platform_admin: bool
    plan_id: int
    plan_slug: str | None = None
    plan_title: str | None = None
    status: str
    avatar_url: str


class UserListResponse(BaseModel):
    """Paginated users."""

    items: list[UserListItem]
    total: int
    page: int
    page_size: int


class UserPatchRequest(BaseModel):
    """Partial user update."""

    name: str | None = None
    surname: str | None = None
    is_active: bool | None = None
    is_platform_admin: bool | None = None
    plan_id: int | None = None
    status: str | None = None


class AnalyticsOverview(BaseModel):
    """Dashboard KPI counts."""

    users_total: int
    users_active: int
    users_admins: int
    documents_total: int
    transcriptions_total: int
    companies_total: int
    folders_total: int


class TimeseriesPoint(BaseModel):
    """Single day count."""

    date: str
    count: int


class PlanBreakdownItem(BaseModel):
    """Users per plan."""

    plan_id: int
    slug: str
    title: str
    users: int
    price_rub_month: int = 0
    revenue_rub_month: int = 0


class AnalyticsResponse(BaseModel):
    """Full analytics payload."""

    overview: AnalyticsOverview
    registrations: list[TimeseriesPoint]
    document_uploads: list[TimeseriesPoint]
    plans: list[PlanBreakdownItem]
    revenue_rub_month: int = 0


class ServiceHealth(BaseModel):
    """Health of one platform service."""

    name: str
    kind: str
    status: str
    latency_ms: int | None = None
    detail: str | None = None


class BrokerQueueStats(BaseModel):
    """Per-queue RabbitMQ stats."""

    name: str
    vhost: str = "/"
    messages: int = 0
    messages_ready: int = 0
    messages_unacked: int = 0
    consumers: int = 0
    publish_rate: float = 0.0
    deliver_rate: float = 0.0


class BrokerStats(BaseModel):
    """RabbitMQ broker overview."""

    status: str
    detail: str | None = None
    rabbitmq_version: str | None = None
    publish_rate: float = 0.0
    deliver_rate: float = 0.0
    ack_rate: float = 0.0
    connections: int = 0
    channels: int = 0
    exchanges: int = 0
    queues: int = 0
    consumers: int = 0
    messages_ready: int = 0
    messages_unacked: int = 0
    messages_total: int = 0
    mem_used_mb: float = 0.0
    mem_limit_mb: float = 0.0
    mem_percent: float = 0.0
    proc_used: int = 0
    proc_total: int = 0
    disk_free_mb: float | None = None
    queues_detail: list[BrokerQueueStats] = []


class OutboxStats(BaseModel):
    """Transactional outbox backlog."""

    pending: int = 0
    published: int = 0
    failed: int = 0
    total: int = 0
    by_status: dict[str, int] = {}


class HostMetrics(BaseModel):
    """Host / container CPU and RAM (from admin-api process view)."""

    cpu_percent: float = 0.0
    ram_percent: float = 0.0
    ram_used_mb: float = 0.0
    ram_total_mb: float = 0.0
    load_avg_1m: float | None = None


class DatabaseMetrics(BaseModel):
    """Postgres size and activity."""

    size_bytes: int = 0
    size_mb: float = 0.0
    connections: int = 0
    active_queries: int = 0
    cache_hit_ratio: float | None = None
    deadlocks: int | None = None


class ResourceHistoryPoint(BaseModel):
    """One sample in the rolling resource history."""

    ts: str
    cpu_percent: float
    ram_percent: float
    ram_used_mb: float
    db_size_mb: float
    db_connections: int
    rmq_mem_percent: float
    rmq_messages: int
    rmq_publish_rate: float


class SystemDashboardResponse(BaseModel):
    """Combined ops dashboard payload."""

    services: list[ServiceHealth]
    broker: BrokerStats
    outbox: OutboxStats
    host: HostMetrics
    database: DatabaseMetrics
    history: list[ResourceHistoryPoint] = []
    postgres_ok: bool
    healthy_count: int
    total_count: int


class SchemaColumn(BaseModel):
    """Table column metadata."""

    name: str
    data_type: str
    is_nullable: bool
    is_primary_key: bool
    default: str | None = None


class SchemaForeignKey(BaseModel):
    """FK edge between tables."""

    constraint_name: str
    from_table: str
    from_column: str
    to_table: str
    to_column: str


class SchemaTable(BaseModel):
    """Table node in schema graph."""

    name: str
    columns: list[SchemaColumn]


class SchemaGraphResponse(BaseModel):
    """Full public schema graph."""

    tables: list[SchemaTable]
    foreign_keys: list[SchemaForeignKey]


class TableRowsResponse(BaseModel):
    """Paginated table preview."""

    table: str
    columns: list[str]
    rows: list[dict[str, Any]]
    total: int
    page: int
    page_size: int
    primary_key: list[str]


class RowMutationRequest(BaseModel):
    """Insert or update row values."""

    values: dict[str, Any]


class RowDeleteRequest(BaseModel):
    """Primary key values for delete."""

    pk: dict[str, Any]


class SqlExecuteRequest(BaseModel):
    """SQL console body."""

    sql: str = Field(min_length=1, max_length=100_000)


class SqlExecuteResponse(BaseModel):
    """SQL execution result."""

    columns: list[str]
    rows: list[dict[str, Any]]
    rows_affected: int | None
    truncated: bool
    statement_type: str


class SavedQueryCreate(BaseModel):
    """Create saved query."""

    title: str = Field(min_length=1, max_length=255)
    sql_text: str = Field(min_length=1)


class SavedQueryUpdate(BaseModel):
    """Update saved query."""

    title: str | None = Field(default=None, min_length=1, max_length=255)
    sql_text: str | None = Field(default=None, min_length=1)


class SavedQueryItem(BaseModel):
    """Saved query row."""

    id: int
    title: str
    sql_text: str
    created_at: datetime
    updated_at: datetime


class AuditLogItem(BaseModel):
    """Audit log row."""

    id: int
    user_id: int
    user_email: str | None = None
    action: str
    sql_text: str | None
    params: str | None
    rows_affected: int | None
    ip_address: str | None
    error: str | None
    created_at: datetime


class AuditLogResponse(BaseModel):
    """Paginated audit log."""

    items: list[AuditLogItem]
    total: int
    page: int
    page_size: int


class BackupFileItem(BaseModel):
    """One backup or log file on disk."""

    name: str
    size_bytes: int
    modified_at: str


class BackupSettingsModel(BaseModel):
    """Editable backup schedule and retention."""

    enabled: bool = False
    schedule_hour: int = Field(default=3, ge=0, le=23)
    schedule_minute: int = Field(default=0, ge=0, le=59)
    retention_days: int = Field(default=14, ge=1, le=3650)
    include_database: bool = True
    include_media: bool = False
    keep_logs_days: int = Field(default=30, ge=1, le=3650)
    last_run_at: str | None = None
    last_run_status: str | None = None
    last_run_error: str | None = None


class BackupSettingsUpdate(BaseModel):
    """Partial update for backup settings."""

    enabled: bool | None = None
    schedule_hour: int | None = Field(default=None, ge=0, le=23)
    schedule_minute: int | None = Field(default=None, ge=0, le=59)
    retention_days: int | None = Field(default=None, ge=1, le=3650)
    include_database: bool | None = None
    include_media: bool | None = None
    keep_logs_days: int | None = Field(default=None, ge=1, le=3650)


class BackupOverviewResponse(BaseModel):
    """Backups dashboard payload."""

    settings: BackupSettingsModel
    next_run_at: str | None
    backup_dir: str
    pg_dump_available: bool
    files: list[BackupFileItem]
    logs: list[BackupFileItem]
    total_size_bytes: int


class BackupRunResponse(BaseModel):
    """Result of a manual / scheduled backup."""

    status: str
    created: list[str] = []
    cleanup: dict[str, int] = {}
    engine: str | None = None



class PlanLimitItem(BaseModel):
    """Single plan limit key/value."""

    limit_key: str
    limit_value: int


class PlanItem(BaseModel):
    """Plan catalogue row for admin UI."""

    id: int
    title: str
    slug: str
    price_rub_month: int
    is_active: bool
    description: str = ""
    sort_order: int = 0
    is_public: bool = True
    badge: str | None = None
    features: list[str] = Field(default_factory=list)
    limits: list[PlanLimitItem] = Field(default_factory=list)
    users_count: int = 0


class PlanListResponse(BaseModel):
    """List of plans."""

    items: list[PlanItem]


class PlanUpsertRequest(BaseModel):
    """Create or replace plan fields + limits."""

    title: str = Field(min_length=1, max_length=255)
    slug: str = Field(min_length=2, max_length=64)
    price_rub_month: int = Field(ge=0, le=10_000_000)
    is_active: bool = True
    description: str = ""
    sort_order: int = 0
    is_public: bool = True
    badge: str | None = Field(default=None, max_length=64)
    features: list[str] = Field(default_factory=list)
    limits: dict[str, int] = Field(default_factory=dict)


class PlanPatchRequest(BaseModel):
    """Partial plan update."""

    title: str | None = Field(default=None, min_length=1, max_length=255)
    slug: str | None = Field(default=None, min_length=2, max_length=64)
    price_rub_month: int | None = Field(default=None, ge=0, le=10_000_000)
    is_active: bool | None = None
    description: str | None = None
    sort_order: int | None = None
    is_public: bool | None = None
    badge: str | None = Field(default=None, max_length=64)
    features: list[str] | None = None
    limits: dict[str, int] | None = None


class AnnouncementItem(BaseModel):
    """Workspace announcement for admin CRUD."""

    id: int
    title: str
    body: str
    severity: Literal["info", "warning", "critical"] = "info"
    is_active: bool = True
    deliver_banner: bool = True
    deliver_inbox: bool = False
    deliver_email: bool = False
    deliver_telegram: bool = False
    broadcast_status: str = "draft"
    broadcast_started_at: datetime | None = None
    broadcast_finished_at: datetime | None = None
    broadcast_stats: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime


class AnnouncementListResponse(BaseModel):
    """List of workspace announcements."""

    items: list[AnnouncementItem]


class AnnouncementUpsertRequest(BaseModel):
    """Create announcement payload."""

    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=4000)
    severity: Literal["info", "warning", "critical"] = "info"
    is_active: bool = True
    deliver_banner: bool = True
    deliver_inbox: bool = False
    deliver_email: bool = False
    deliver_telegram: bool = False


class AnnouncementPatchRequest(BaseModel):
    """Partial announcement update."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    body: str | None = Field(default=None, min_length=1, max_length=4000)
    severity: Literal["info", "warning", "critical"] | None = None
    is_active: bool | None = None
    deliver_banner: bool | None = None
    deliver_inbox: bool | None = None
    deliver_email: bool | None = None
    deliver_telegram: bool | None = None


class AnnouncementSendRequest(BaseModel):
    """Queue broadcast delivery for an announcement."""

    force: bool = False
