"""Tests for random Город + city display names."""

from __future__ import annotations

from pathlib import Path

from core_api.auth.display_name import (
    DEFAULT_GIVEN_NAME,
    FALLBACK_CITY,
    load_city_surnames,
    pick_random_display_name,
)


def test_load_city_surnames_skips_comments_and_blanks(tmp_path: Path) -> None:
    path = tmp_path / "cities.txt"
    path.write_text(
        "# comment\n\nМосква\n  Казань  \n# another\nСочи\n",
        encoding="utf-8",
    )
    assert load_city_surnames(path) == ["Москва", "Казань", "Сочи"]


def test_load_city_surnames_fallback_when_empty(tmp_path: Path) -> None:
    path = tmp_path / "empty.txt"
    path.write_text("# only comments\n\n", encoding="utf-8")
    assert load_city_surnames(path) == [FALLBACK_CITY]


def test_pick_random_display_name_uses_gorod_and_file(
    tmp_path: Path,
) -> None:
    path = tmp_path / "cities.txt"
    path.write_text("Новосибирск\n", encoding="utf-8")
    name, surname = pick_random_display_name(path=path)
    assert name == DEFAULT_GIVEN_NAME
    assert name == "Город"
    assert surname == "Новосибирск"


def test_pick_random_display_name_default_file_loads() -> None:
    from core_api.auth.display_name import CITIES_FILE

    assert CITIES_FILE.is_file()
    name, surname = pick_random_display_name()
    assert name == "Город"
    assert isinstance(surname, str)
    assert len(surname) > 0
