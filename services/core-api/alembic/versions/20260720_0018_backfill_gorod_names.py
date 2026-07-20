"""Backfill empty user names as Город + random city from cities.txt."""

from __future__ import annotations

import secrets
from collections.abc import Sequence
from pathlib import Path

import sqlalchemy as sa
from alembic import op

revision: str = "20260720_0018"
down_revision: str | None = "20260720_0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

GIVEN_NAME = "Город"
CITIES_FILE = (
    Path(__file__).resolve().parents[2] / "src" / "core_api" / "data" / "cities.txt"
)


def _load_cities() -> list[str]:
    if not CITIES_FILE.is_file():
        return ["Неизвестный"]
    cities = [
        line.strip()
        for line in CITIES_FILE.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    ]
    return cities if cities else ["Неизвестный"]


def upgrade() -> None:
    cities = _load_cities()
    conn = op.get_bind()
    rows = conn.execute(
        sa.text(
            """
            SELECT id
            FROM users
            WHERE coalesce(trim(name), '') = ''
               OR coalesce(trim(surname), '') = ''
            """
        )
    ).fetchall()
    for (user_id,) in rows:
        conn.execute(
            sa.text(
                """
                UPDATE users
                SET name = :name, surname = :surname
                WHERE id = :id
                """
            ),
            {
                "name": GIVEN_NAME,
                "surname": secrets.choice(cities),
                "id": user_id,
            },
        )


def downgrade() -> None:
    # Irreversible data backfill — leave placeholders in place.
    pass
