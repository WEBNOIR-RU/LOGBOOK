"""Add folders.owner_id and folder_members for shared folders."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260721_0023"
down_revision: str | None = "20260720_0022"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ROLE_OWNER = 1


def upgrade() -> None:
    op.add_column(
        "folders",
        sa.Column("owner_id", sa.Integer(), nullable=True),
    )
    op.execute(
        """
        UPDATE folders AS f
        SET owner_id = w.owner_id
        FROM workspaces AS w
        WHERE f.workspace_id = w.id
          AND f.owner_id IS NULL
        """
    )
    op.alter_column("folders", "owner_id", nullable=False)
    op.create_foreign_key(
        "fk_folders_owner_id_users",
        "folders",
        "users",
        ["owner_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.create_index("ix_folders_owner_id", "folders", ["owner_id"])

    op.create_table(
        "folder_members",
        sa.Column("folder_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("role_id", sa.Integer(), nullable=False),
        sa.Column(
            "joined_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["folder_id"],
            ["folders.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["role_id"],
            ["roles.id"],
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("folder_id", "user_id"),
    )
    op.create_index(
        "ix_folder_members_user_id",
        "folder_members",
        ["user_id"],
    )
    op.create_index(
        "ix_folder_members_role_id",
        "folder_members",
        ["role_id"],
    )

    op.execute(
        sa.text(
            """
            INSERT INTO folder_members (folder_id, user_id, role_id)
            SELECT f.id, f.owner_id, :role_owner
            FROM folders AS f
            ON CONFLICT DO NOTHING
            """
        ).bindparams(role_owner=ROLE_OWNER)
    )


def downgrade() -> None:
    op.drop_index("ix_folder_members_role_id", table_name="folder_members")
    op.drop_index("ix_folder_members_user_id", table_name="folder_members")
    op.drop_table("folder_members")
    op.drop_index("ix_folders_owner_id", table_name="folders")
    op.drop_constraint("fk_folders_owner_id_users", "folders", type_="foreignkey")
    op.drop_column("folders", "owner_id")
