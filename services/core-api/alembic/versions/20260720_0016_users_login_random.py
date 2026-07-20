"""Regenerate users.login as LB_ + random alphanumeric suffix."""

from collections.abc import Sequence

from alembic import op

revision: str = "20260720_0016"
down_revision: str | None = "20260720_0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Reference u.id so PostgreSQL evaluates the suffix once per row.
    op.execute(
        """
        UPDATE users AS u
        SET login = 'LB_' || (
            SELECT string_agg(
                substr(
                    'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
                    1 + (
                        abs(
                            hashtext(
                                random()::text || u.id::text || g::text
                            )
                        ) % 36
                    ),
                    1
                ),
                ''
                ORDER BY g
            )
            FROM generate_series(1, 8) AS g
        )
        """
    )


def downgrade() -> None:
    op.execute(
        """
        UPDATE users
        SET login = 'lb' || lpad(id::text, 5, '0')
        """
    )
