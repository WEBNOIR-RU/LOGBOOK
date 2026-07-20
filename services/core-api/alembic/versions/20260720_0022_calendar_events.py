"""Add calendar_events table for personal and company calendars."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260720_0022"
down_revision: str | None = "20260720_0021"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "calendar_events",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("workspace_id", sa.Integer(), nullable=False),
        sa.Column("creator_id", sa.Integer(), nullable=True),
        sa.Column("scope", sa.String(length=16), nullable=False),
        sa.Column("title", sa.String(length=512), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "status",
            sa.String(length=64),
            nullable=False,
            server_default="Запланировано",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "scope IN ('personal', 'company')",
            name="ck_calendar_events_scope",
        ),
        sa.CheckConstraint(
            "ends_at >= starts_at",
            name="ck_calendar_events_ends_after_starts",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"],
            ["workspaces.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["creator_id"],
            ["users.id"],
            ondelete="SET NULL",
        ),
    )
    op.create_index(
        "ix_calendar_events_workspace_id",
        "calendar_events",
        ["workspace_id"],
    )
    op.create_index(
        "ix_calendar_events_creator_id",
        "calendar_events",
        ["creator_id"],
    )
    op.create_index(
        "ix_calendar_events_workspace_scope_starts",
        "calendar_events",
        ["workspace_id", "scope", "starts_at"],
    )
    op.create_index(
        "ix_calendar_events_workspace_starts",
        "calendar_events",
        ["workspace_id", "starts_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_calendar_events_workspace_starts",
        table_name="calendar_events",
    )
    op.drop_index(
        "ix_calendar_events_workspace_scope_starts",
        table_name="calendar_events",
    )
    op.drop_index("ix_calendar_events_creator_id", table_name="calendar_events")
    op.drop_index("ix_calendar_events_workspace_id", table_name="calendar_events")
    op.drop_table("calendar_events")
