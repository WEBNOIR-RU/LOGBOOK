"""Add companies.kind to distinguish personal vs team companies."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260721_0025"
down_revision: str | None = "20260721_0024"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "companies",
        sa.Column(
            "kind",
            sa.String(length=16),
            nullable=False,
            server_default="personal",
        ),
    )
    op.create_check_constraint(
        "ck_companies_kind",
        "companies",
        "kind IN ('personal', 'team')",
    )
    op.execute(
        sa.text(
            "UPDATE companies SET kind = 'team' WHERE name <> 'Личное'",
        ),
    )
    op.alter_column("companies", "kind", server_default=None)


def downgrade() -> None:
    op.drop_constraint("ck_companies_kind", "companies", type_="check")
    op.drop_column("companies", "kind")
