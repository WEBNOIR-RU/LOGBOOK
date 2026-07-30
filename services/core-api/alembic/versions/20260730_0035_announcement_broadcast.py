"""Announcement broadcast channels, status, and delivery dedupe."""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260730_0035"
down_revision: str | Sequence[str] | None = "20260730_0034"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "workspace_announcements",
        sa.Column(
            "deliver_banner",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
    )
    op.add_column(
        "workspace_announcements",
        sa.Column(
            "deliver_inbox",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "workspace_announcements",
        sa.Column(
            "deliver_email",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "workspace_announcements",
        sa.Column(
            "deliver_telegram",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "workspace_announcements",
        sa.Column(
            "broadcast_status",
            sa.String(length=16),
            nullable=False,
            server_default="draft",
        ),
    )
    op.add_column(
        "workspace_announcements",
        sa.Column("broadcast_started_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "workspace_announcements",
        sa.Column("broadcast_finished_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "workspace_announcements",
        sa.Column(
            "broadcast_stats",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
    )

    op.create_table(
        "announcement_deliveries",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("announcement_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("channel", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["announcement_id"],
            ["workspace_announcements.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint(
            "announcement_id",
            "user_id",
            "channel",
            name="uq_announcement_deliveries_announcement_user_channel",
        ),
    )
    op.create_index(
        "ix_announcement_deliveries_announcement_id",
        "announcement_deliveries",
        ["announcement_id"],
    )
    op.create_index(
        "ix_announcement_deliveries_user_id",
        "announcement_deliveries",
        ["user_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_announcement_deliveries_user_id",
        table_name="announcement_deliveries",
    )
    op.drop_index(
        "ix_announcement_deliveries_announcement_id",
        table_name="announcement_deliveries",
    )
    op.drop_table("announcement_deliveries")
    op.drop_column("workspace_announcements", "broadcast_stats")
    op.drop_column("workspace_announcements", "broadcast_finished_at")
    op.drop_column("workspace_announcements", "broadcast_started_at")
    op.drop_column("workspace_announcements", "broadcast_status")
    op.drop_column("workspace_announcements", "deliver_telegram")
    op.drop_column("workspace_announcements", "deliver_email")
    op.drop_column("workspace_announcements", "deliver_inbox")
    op.drop_column("workspace_announcements", "deliver_banner")
