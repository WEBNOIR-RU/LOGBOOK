"""Placeholder revision matching restored dump head.

Do not run upgrade against a restored tovarishch DB — use:
  alembic stamp 20260525_0014
"""

from collections.abc import Sequence

revision: str = "20260525_0014"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """No-op: schema comes from the production dump restore."""


def downgrade() -> None:
    """No-op placeholder."""
