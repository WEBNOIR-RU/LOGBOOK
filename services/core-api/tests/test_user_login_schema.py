"""Tests for User.login column metadata and MeResponse schema."""

from __future__ import annotations

import pytest
from pydantic import ValidationError
from sqlalchemy import String

from core_api.models.auth import User
from core_api.schemas import MeResponse


def test_user_login_column_constraints() -> None:
    column = User.__table__.c.login
    assert column.nullable is False
    assert column.unique is True
    assert isinstance(column.type, String)
    assert column.type.length == 16


def test_me_response_includes_login() -> None:
    payload = MeResponse.model_validate(
        {
            "id": 1,
            "login": "LB_A7K2M9X4",
            "email": "user@example.com",
            "name": "Tim",
            "surname": "Makarenko",
            "status": "active",
            "avatar_url": "",
            "is_active": True,
            "plan_id": 1,
            "marketing_opt_in": False,
        }
    )
    dumped = payload.model_dump()
    assert dumped["login"] == "LB_A7K2M9X4"
    assert dumped["id"] == 1


def test_me_response_requires_login() -> None:
    with pytest.raises(ValidationError):
        MeResponse.model_validate(
            {
                "id": 1,
                "email": "user@example.com",
                "name": "Tim",
                "surname": "Makarenko",
                "status": "active",
                "avatar_url": "",
                "is_active": True,
                "plan_id": 1,
                "marketing_opt_in": False,
            }
        )
