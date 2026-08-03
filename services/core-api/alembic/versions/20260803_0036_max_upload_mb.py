"""Seed per-plan max upload size (MB); owner = 1 GiB."""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260803_0036"
down_revision: str | Sequence[str] | None = "20260730_0035"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

LIMIT_KEY = "max_upload_mb"

# Free → Start → Profi → Business → Owner (decreasing from 1 GiB)
UPLOAD_MB_BY_PLAN: dict[int, int] = {
    1: 50,
    2: 100,
    3: 256,
    4: 512,
    5: 1024,
}


def upgrade() -> None:
    conn = op.get_bind()
    for plan_id, value in UPLOAD_MB_BY_PLAN.items():
        conn.execute(
            sa.text(
                """
                INSERT INTO plan_limits (plan_id, limit_key, limit_value)
                VALUES (:plan_id, :key, :value)
                ON CONFLICT (plan_id, limit_key)
                DO UPDATE SET limit_value = EXCLUDED.limit_value
                """
            ),
            {"plan_id": plan_id, "key": LIMIT_KEY, "value": value},
        )


def downgrade() -> None:
    op.execute(sa.text(f"DELETE FROM plan_limits WHERE limit_key = '{LIMIT_KEY}'"))
