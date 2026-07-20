"""Random display name for new accounts (Город + city surname)."""

from __future__ import annotations

import secrets
from pathlib import Path

DEFAULT_GIVEN_NAME = "Город"
FALLBACK_CITY = "Неизвестный"
CITIES_FILE = Path(__file__).resolve().parent.parent / "data" / "cities.txt"


def load_city_surnames(path: Path | None = None) -> list[str]:
    """Load city names from a UTF-8 text file (one city per line).

    Args:
        path: Optional override path; defaults to package ``cities.txt``.

    Returns:
        Non-empty list of city surnames (falls back to a single default).
    """
    target = path if path is not None else CITIES_FILE
    if not target.is_file():
        return [FALLBACK_CITY]

    cities: list[str] = []
    for raw in target.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        cities.append(line)

    return cities if cities else [FALLBACK_CITY]


def pick_random_display_name(*, path: Path | None = None) -> tuple[str, str]:
    """Return ``(name, surname)`` for a newly created account.

    Name is always ``Город``; surname is a random city from the list file.
    The user can change both fields later in profile.

    Args:
        path: Optional cities file override.

    Returns:
        Tuple of given name and city surname.
    """
    cities = load_city_surnames(path)
    return DEFAULT_GIVEN_NAME, secrets.choice(cities)
