"""Add plan_period_end_at and workspace announcements."""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260730_0034"
down_revision: str | Sequence[str] | None = "20260726_0033"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("plan_period_end_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "workspace_announcements",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("severity", sa.String(length=16), nullable=False, server_default="info"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_by_admin_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["created_by_admin_id"],
            ["users.id"],
            ondelete="SET NULL",
        ),
    )
    op.create_table(
        "announcement_dismissals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("announcement_id", sa.Integer(), nullable=False),
        sa.Column("dismissed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["announcement_id"],
            ["workspace_announcements.id"],
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "user_id",
            "announcement_id",
            name="uq_announcement_dismissals_user_announcement",
        ),
    )
    op.create_index(
        "ix_announcement_dismissals_user_id",
        "announcement_dismissals",
        ["user_id"],
    )
    op.create_index(
        "ix_announcement_dismissals_announcement_id",
        "announcement_dismissals",
        ["announcement_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_announcement_dismissals_announcement_id",
        table_name="announcement_dismissals",
    )
    op.drop_index(
        "ix_announcement_dismissals_user_id",
        table_name="announcement_dismissals",
    )
    op.drop_table("announcement_dismissals")
    op.drop_table("workspace_announcements")
    op.drop_column("users", "plan_period_end_at")
