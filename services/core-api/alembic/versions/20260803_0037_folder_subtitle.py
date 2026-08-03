"""Add folders.subtitle for editable folder captions."""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260803_0037"
down_revision: str | Sequence[str] | None = "20260803_0036"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "folders",
        sa.Column(
            "subtitle",
            sa.String(length=255),
            nullable=False,
            server_default="",
        ),
    )
    op.alter_column("folders", "subtitle", server_default=None)


def downgrade() -> None:
    op.drop_column("folders", "subtitle")
