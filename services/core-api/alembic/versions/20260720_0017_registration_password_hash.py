"""Add password_hash to registration_challenges for email+password OTP signup."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260720_0017"
down_revision: str | None = "20260720_0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "registration_challenges",
        sa.Column("password_hash", sa.String(length=255), nullable=True),
    )
    op.execute(
        """
        UPDATE registration_challenges
        SET password_hash = ''
        WHERE password_hash IS NULL
        """
    )
    op.alter_column(
        "registration_challenges",
        "password_hash",
        existing_type=sa.String(length=255),
        nullable=False,
    )


def downgrade() -> None:
    op.drop_column("registration_challenges", "password_hash")
