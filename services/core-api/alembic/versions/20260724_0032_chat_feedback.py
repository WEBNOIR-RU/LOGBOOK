"""Chat user_id, reactions, and product survey responses.

Revision ID: 20260724_0032
Revises: 20260723_0031
Create Date: 2026-07-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20260724_0032"
down_revision: str | None = "20260723_0031"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "chat_messages",
        sa.Column("user_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_chat_messages_user_id_users",
        "chat_messages",
        "users",
        ["user_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_chat_messages_user_id", "chat_messages", ["user_id"])

    op.create_table(
        "chat_reactions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("message_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("value", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["message_id"],
            ["chat_messages.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "message_id",
            "user_id",
            name="uq_chat_reactions_message_user",
        ),
    )
    op.create_index("ix_chat_reactions_message_id", "chat_reactions", ["message_id"])
    op.create_index("ix_chat_reactions_user_id", "chat_reactions", ["user_id"])
    op.create_index("ix_chat_reactions_value", "chat_reactions", ["value"])

    op.create_table(
        "product_survey_responses",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("survey_key", sa.String(length=64), nullable=False),
        sa.Column(
            "answers",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_product_survey_responses_user_id",
        "product_survey_responses",
        ["user_id"],
    )
    op.create_index(
        "ix_product_survey_responses_survey_key",
        "product_survey_responses",
        ["survey_key"],
    )
    op.create_index(
        "ix_product_survey_responses_created_at",
        "product_survey_responses",
        ["created_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_product_survey_responses_created_at",
        table_name="product_survey_responses",
    )
    op.drop_index(
        "ix_product_survey_responses_survey_key",
        table_name="product_survey_responses",
    )
    op.drop_index(
        "ix_product_survey_responses_user_id",
        table_name="product_survey_responses",
    )
    op.drop_table("product_survey_responses")

    op.drop_index("ix_chat_reactions_value", table_name="chat_reactions")
    op.drop_index("ix_chat_reactions_user_id", table_name="chat_reactions")
    op.drop_index("ix_chat_reactions_message_id", table_name="chat_reactions")
    op.drop_table("chat_reactions")

    op.drop_index("ix_chat_messages_user_id", table_name="chat_messages")
    op.drop_constraint(
        "fk_chat_messages_user_id_users",
        "chat_messages",
        type_="foreignkey",
    )
    op.drop_column("chat_messages", "user_id")
