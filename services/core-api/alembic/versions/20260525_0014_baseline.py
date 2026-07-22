"""Baseline schema for empty databases (revision 20260525_0014).

On a restored production dump the schema already exists — upgrade is a no-op
(or stamp with: alembic stamp 20260525_0014).

On a fresh Postgres (CI / first compose up) this revision applies
``alembic/baseline_0014_schema.sql`` plus reference seeds, then later
revisions migrate forward.
"""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path

import sqlalchemy as sa
from alembic import op

revision: str = "20260525_0014"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# versions/../baseline_0014_schema.sql
_SCHEMA_FILE = Path(__file__).resolve().parents[1] / "baseline_0014_schema.sql"

_ROLES: tuple[tuple[int, str], ...] = (
    (1, "owner"),
    (2, "member"),
    (3, "admin"),
)

# id, title, is_active, slug, price_rub_month
_PLANS: tuple[tuple[int, str, bool, str, int], ...] = (
    (1, "Free", True, "free", 0),
    (2, "Старт", True, "start", 990),
    (3, "Профи", True, "profi", 2990),
    (4, "Бизнес", True, "business", 7990),
    (5, "Владелец", False, "owner", 0),
)

# Baseline-era quotas (audio / chat / docs / meetings). Folder-chat limits
# are added by 20260720_0020; meeting quotas removed by 20260721_0026.
_PLAN_LIMITS: dict[int, dict[str, int]] = {
    1: {
        "max_audio_hours_month": 2,
        "max_chat_requests_month": 5,
        "max_documents_per_folder": 3,
        "max_meetings_month": 2,
    },
    2: {
        "max_audio_hours_month": 10,
        "max_chat_requests_month": 30,
        "max_documents_per_folder": 5,
        "max_meetings_month": 10,
    },
    3: {
        "max_audio_hours_month": 30,
        "max_chat_requests_month": 90,
        "max_documents_per_folder": 10,
        "max_meetings_month": 30,
    },
    4: {
        "max_audio_hours_month": 100,
        "max_chat_requests_month": 300,
        "max_documents_per_folder": 20,
        "max_meetings_month": 100,
    },
    5: {
        "max_audio_hours_month": 10_000,
        "max_chat_requests_month": 100_000,
        "max_documents_per_folder": 1000,
        "max_meetings_month": 100_000,
    },
}


def _split_sql(sql: str) -> list[str]:
    """Split pg_dump-style SQL into executable statements."""
    statements: list[str] = []
    buf: list[str] = []
    for line in sql.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("--"):
            continue
        buf.append(line)
        if stripped.endswith(";"):
            stmt = "\n".join(buf).strip()
            if stmt:
                statements.append(stmt)
            buf = []
    if buf:
        stmt = "\n".join(buf).strip()
        if stmt:
            statements.append(stmt)
    return statements


def _seed_reference_data(bind: sa.Connection) -> None:
    """Insert catalogue rows required by later data migrations."""
    for role_id, title in _ROLES:
        bind.execute(
            sa.text(
                """
                INSERT INTO roles (id, title)
                VALUES (:id, :title)
                ON CONFLICT (id) DO NOTHING
                """
            ),
            {"id": role_id, "title": title},
        )

    for plan_id, title, is_active, slug, price in _PLANS:
        bind.execute(
            sa.text(
                """
                INSERT INTO plans (id, title, is_active, slug, price_rub_month)
                VALUES (:id, :title, :is_active, :slug, :price)
                ON CONFLICT (id) DO NOTHING
                """
            ),
            {
                "id": plan_id,
                "title": title,
                "is_active": is_active,
                "slug": slug,
                "price": price,
            },
        )

    for plan_id, limits in _PLAN_LIMITS.items():
        for limit_key, limit_value in limits.items():
            bind.execute(
                sa.text(
                    """
                    INSERT INTO plan_limits (plan_id, limit_key, limit_value)
                    VALUES (:plan_id, :limit_key, :limit_value)
                    ON CONFLICT DO NOTHING
                    """
                ),
                {
                    "plan_id": plan_id,
                    "limit_key": limit_key,
                    "limit_value": limit_value,
                },
            )

    for table, seq in (
        ("roles", "roles_id_seq"),
        ("plans", "plans_id_seq"),
        ("plan_limits", "plan_limits_id_seq"),
    ):
        bind.execute(
            sa.text(
                f"SELECT setval('{seq}', COALESCE((SELECT MAX(id) FROM {table}), 1))"
            )
        )


def upgrade() -> None:
    """Apply baseline DDL when ``users`` is missing; no-op on restored dumps."""
    bind = op.get_bind()
    exists = bind.execute(sa.text("SELECT to_regclass('public.users')")).scalar()
    if exists is not None:
        return

    sql = _SCHEMA_FILE.read_text(encoding="utf-8")
    for statement in _split_sql(sql):
        # Skip session tweaks that break later unqualified Alembic DDL.
        if "set_config('search_path'" in statement.replace(" ", ""):
            continue
        if statement.upper().startswith("SET "):
            continue
        bind.execute(sa.text(statement))

    bind.execute(sa.text("SET search_path TO public"))
    _seed_reference_data(bind)


def downgrade() -> None:
    """Baseline downgrade is intentionally unsupported."""
    raise NotImplementedError("Cannot downgrade past baseline schema")
