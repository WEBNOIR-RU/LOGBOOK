"""Drop meeting quotas; unlimited folder docs for Profi.

Billing meters uploaded audio time only. Folder document caps remain
for Free/Start; Profi (and higher) get effectively unlimited docs.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260721_0026"
down_revision: str | None = "20260721_0025"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# plan_id → max_documents_per_folder after this change
# 3 = profi, 4 = business, 5 = owner — no practical folder cap
UNLIMITED_FOLDER_DOCS: dict[int, int] = {
    3: 1_000_000,
    4: 1_000_000,
    5: 1_000_000,
}


def upgrade() -> None:
    op.execute("DELETE FROM plan_limits WHERE limit_key = 'max_meetings_month'")

    conn = op.get_bind()
    for plan_id, value in UNLIMITED_FOLDER_DOCS.items():
        conn.execute(
            sa.text(
                """
                UPDATE plan_limits
                SET limit_value = :value
                WHERE plan_id = :plan_id
                  AND limit_key = 'max_documents_per_folder'
                """
            ),
            {"plan_id": plan_id, "value": value},
        )


def downgrade() -> None:
    # Restore previous meeting quotas (snapshot values).
    meetings: dict[int, int] = {
        1: 2,
        2: 10,
        3: 30,
        4: 100,
        5: 100_000,
    }
    conn = op.get_bind()
    for plan_id, value in meetings.items():
        conn.execute(
            sa.text(
                """
                INSERT INTO plan_limits (plan_id, limit_key, limit_value)
                VALUES (:plan_id, 'max_meetings_month', :value)
                ON CONFLICT (plan_id, limit_key) DO NOTHING
                """
            ),
            {"plan_id": plan_id, "value": value},
        )

    folder_docs: dict[int, int] = {
        3: 10,
        4: 20,
        5: 1000,
    }
    for plan_id, value in folder_docs.items():
        conn.execute(
            sa.text(
                """
                UPDATE plan_limits
                SET limit_value = :value
                WHERE plan_id = :plan_id
                  AND limit_key = 'max_documents_per_folder'
                """
            ),
            {"plan_id": plan_id, "value": value},
        )
