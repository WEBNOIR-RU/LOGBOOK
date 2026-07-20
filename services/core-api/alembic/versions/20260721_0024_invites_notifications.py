"""Add invites and notifications tables for pending invites inbox."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260721_0024"
down_revision: str | None = "20260721_0023"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "invites",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("folder_id", sa.Integer(), nullable=True),
        sa.Column("company_id", sa.Integer(), nullable=True),
        sa.Column("inviter_id", sa.Integer(), nullable=False),
        sa.Column("invitee_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "kind IN ('folder', 'company')",
            name="ck_invites_kind",
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'declined', 'cancelled')",
            name="ck_invites_status",
        ),
        sa.CheckConstraint(
            "("
            "kind = 'folder' AND folder_id IS NOT NULL AND company_id IS NULL"
            ") OR ("
            "kind = 'company' AND company_id IS NOT NULL AND folder_id IS NULL"
            ")",
            name="ck_invites_target",
        ),
        sa.ForeignKeyConstraint(
            ["folder_id"],
            ["folders.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["company_id"],
            ["companies.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["inviter_id"],
            ["users.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["invitee_id"],
            ["users.id"],
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_invites_invitee_id", "invites", ["invitee_id"])
    op.create_index("ix_invites_inviter_id", "invites", ["inviter_id"])
    op.create_index("ix_invites_folder_id", "invites", ["folder_id"])
    op.create_index("ix_invites_company_id", "invites", ["company_id"])
    op.create_index("ix_invites_status", "invites", ["status"])
    op.create_index(
        "uq_invites_pending_folder",
        "invites",
        ["folder_id", "invitee_id"],
        unique=True,
        postgresql_where=sa.text(
            "status = 'pending' AND kind = 'folder' AND folder_id IS NOT NULL"
        ),
    )
    op.create_index(
        "uq_invites_pending_company",
        "invites",
        ["company_id", "invitee_id"],
        unique=True,
        postgresql_where=sa.text(
            "status = 'pending' AND kind = 'company' AND company_id IS NOT NULL"
        ),
    )

    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("invite_id", sa.Integer(), nullable=True),
        sa.Column(
            "payload",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "is_read",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "kind IN ("
            "'folder_invite', 'company_invite', 'system', 'update', 'news', 'share'"
            ")",
            name="ck_notifications_kind",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["invite_id"],
            ["invites.id"],
            ondelete="SET NULL",
        ),
    )
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"])
    op.create_index(
        "ix_notifications_user_created",
        "notifications",
        ["user_id", "created_at"],
    )
    op.create_index(
        "ix_notifications_user_unread",
        "notifications",
        ["user_id", "is_read"],
    )
    op.create_index("ix_notifications_invite_id", "notifications", ["invite_id"])


def downgrade() -> None:
    op.drop_index("ix_notifications_invite_id", table_name="notifications")
    op.drop_index("ix_notifications_user_unread", table_name="notifications")
    op.drop_index("ix_notifications_user_created", table_name="notifications")
    op.drop_index("ix_notifications_user_id", table_name="notifications")
    op.drop_table("notifications")

    op.drop_index("uq_invites_pending_company", table_name="invites")
    op.drop_index("uq_invites_pending_folder", table_name="invites")
    op.drop_index("ix_invites_status", table_name="invites")
    op.drop_index("ix_invites_company_id", table_name="invites")
    op.drop_index("ix_invites_folder_id", table_name="invites")
    op.drop_index("ix_invites_inviter_id", table_name="invites")
    op.drop_index("ix_invites_invitee_id", table_name="invites")
    op.drop_table("invites")
