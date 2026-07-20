"""Add folder chat question limits to match public tariff table."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260720_0020"
down_revision: str | None = "20260720_0019"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# plan_id → max questions per folder (from product tariff table)
FOLDER_CHAT_LIMITS: dict[int, int] = {
    1: 3,  # Free
    2: 10,  # Старт
    3: 20,  # Профи
    4: 50,  # Бизнес
    5: 1000,  # Владелец
}


def upgrade() -> None:
    conn = op.get_bind()
    for plan_id, value in FOLDER_CHAT_LIMITS.items():
        exists = conn.execute(
            sa.text(
                """
                SELECT 1
                FROM plan_limits
                WHERE plan_id = :plan_id
                  AND limit_key = 'max_folder_chat_requests_month'
                """
            ),
            {"plan_id": plan_id},
        ).scalar()
        if exists:
            conn.execute(
                sa.text(
                    """
                    UPDATE plan_limits
                    SET limit_value = :value
                    WHERE plan_id = :plan_id
                      AND limit_key = 'max_folder_chat_requests_month'
                    """
                ),
                {"plan_id": plan_id, "value": value},
            )
        else:
            conn.execute(
                sa.text(
                    """
                    INSERT INTO plan_limits (plan_id, limit_key, limit_value)
                    VALUES (:plan_id, 'max_folder_chat_requests_month', :value)
                    """
                ),
                {"plan_id": plan_id, "value": value},
            )


def downgrade() -> None:
    op.execute(
        """
        DELETE FROM plan_limits
        WHERE limit_key = 'max_folder_chat_requests_month'
        """
    )
