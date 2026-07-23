"""Add user_pins for persistent folder/document pins.

Revision ID: 20260723_0029
Revises: 20260722_0028
Create Date: 2026-07-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260723_0029"
down_revision: str | None = "20260722_0028"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "user_pins",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("entity_type", sa.String(length=16), nullable=False),
        sa.Column("entity_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "user_id",
            "entity_type",
            "entity_id",
            name="uq_user_pins_entity",
        ),
    )
    op.create_index("ix_user_pins_user_id", "user_pins", ["user_id"])
    op.create_index("ix_user_pins_entity_id", "user_pins", ["entity_id"])


def downgrade() -> None:
    op.drop_index("ix_user_pins_entity_id", table_name="user_pins")
    op.drop_index("ix_user_pins_user_id", table_name="user_pins")
    op.drop_table("user_pins")
