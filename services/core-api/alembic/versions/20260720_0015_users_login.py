"""Add immutable account login (lb + numeric suffix) to users."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260720_0015"
down_revision: str | None = "20260525_0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("login", sa.String(length=16), nullable=True))
    op.execute(
        """
        UPDATE users
        SET login = 'lb' || lpad(id::text, 5, '0')
        WHERE login IS NULL
        """
    )
    op.alter_column("users", "login", nullable=False)
    op.create_unique_constraint("users_login_key", "users", ["login"])


def downgrade() -> None:
    op.drop_constraint("users_login_key", "users", type_="unique")
    op.drop_column("users", "login")
