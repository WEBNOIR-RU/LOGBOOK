"""Allow folder_invite_accepted notification kind.

Revision ID: 20260722_0028
Revises: 20260721_0027
Create Date: 2026-07-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20260722_0028"
down_revision: str | None = "20260721_0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("ck_notifications_kind", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_kind",
        "notifications",
        "kind IN ("
        "'folder_invite', 'company_invite', 'folder_invite_accepted', "
        "'system', 'update', 'news', 'share'"
        ")",
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE notifications SET kind = 'share' "
            "WHERE kind = 'folder_invite_accepted'"
        )
    )
    op.drop_constraint("ck_notifications_kind", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_kind",
        "notifications",
        "kind IN ("
        "'folder_invite', 'company_invite', 'system', 'update', 'news', 'share'"
        ")",
    )
