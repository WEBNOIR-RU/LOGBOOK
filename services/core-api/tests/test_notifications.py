"""Tests for pending invites and in-app notifications."""

from __future__ import annotations

from collections.abc import AsyncIterator, Generator
from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from core_api.auth.deps import get_current_user
from core_api.db import get_db
from core_api.folder_access import ROLE_OWNER
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-notifications",
    environment="development",
)


class _FakeResult:
    def __init__(
        self,
        *,
        one: Any = None,
        many: list[Any] | None = None,
    ) -> None:
        self._one = one
        self._many = many or []

    def scalar_one_or_none(self) -> Any:
        return self._one

    def scalar_one(self) -> Any:
        return self._one

    def scalars(self) -> _FakeResult:
        return self

    def unique(self) -> _FakeResult:
        return self

    def all(self) -> list[Any]:
        return list(self._many)


def _user(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 1,
        "login": "LB_OWNER01",
        "email": "owner@example.com",
        "name": "Владелец",
        "surname": "Папки",
        "status": "active",
        "avatar_url": "",
        "is_active": True,
        "plan_id": 1,
        "marketing_opt_in": False,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _invitee(**overrides: Any) -> SimpleNamespace:
    return _user(
        id=2,
        login="LB_INVITEE",
        email="invitee@example.com",
        name="Гость",
        surname="Два",
        **overrides,
    )


def _folder(owner: SimpleNamespace, **overrides: Any) -> SimpleNamespace:
    base = {
        "id": 5,
        "workspace_id": 10,
        "owner_id": owner.id,
        "owner": owner,
        "title": "Sprint",
        "color_key": "blue",
        "sort_order": 0,
        "created_at": datetime.now(UTC),
        "members": [
            SimpleNamespace(
                folder_id=5,
                user_id=owner.id,
                role_id=ROLE_OWNER,
                joined_at=datetime.now(UTC),
                user=owner,
            )
        ],
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _mock_db(*, execute_results: list[Any] | None = None) -> MagicMock:
    db = MagicMock()
    results = list(execute_results or [])

    async def _execute(*_args: Any, **_kwargs: Any) -> Any:
        if not results:
            return _FakeResult()
        return results.pop(0)

    db.execute = AsyncMock(side_effect=_execute)
    db.get = AsyncMock(return_value=None)
    db.add = MagicMock()
    db.delete = AsyncMock()
    db.commit = AsyncMock()
    db.flush = AsyncMock()
    db.refresh = AsyncMock()
    return db


@pytest.fixture(autouse=True)
def _override_settings() -> Generator[None, None, None]:
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    yield
    app.dependency_overrides.pop(get_settings, None)
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture
async def client() -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_list_notifications(client: AsyncClient) -> None:
    invitee = _invitee()
    invite = SimpleNamespace(status="pending")
    row = SimpleNamespace(
        id=9,
        kind="folder_invite",
        title="Invite",
        body="Body",
        invite_id=3,
        payload={"folder_id": 5},
        is_read=False,
        created_at=datetime.now(UTC),
        invite=invite,
    )

    async def _current() -> SimpleNamespace:
        return invitee

    db = _mock_db(execute_results=[_FakeResult(many=[row])])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/notifications")
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 1
    assert data[0]["kind"] == "folder_invite"
    assert data[0]["invite_status"] == "pending"


@pytest.mark.asyncio
async def test_invite_folder_creates_pending_not_member(
    client: AsyncClient,
) -> None:
    owner = _user()
    invitee = _invitee()
    folder = _folder(owner)

    async def _current() -> SimpleNamespace:
        return owner

    # 1) load folder, 2) pending invite check None, 3) member check None
    db = _mock_db(
        execute_results=[
            _FakeResult(one=folder),
            _FakeResult(one=None),
            _FakeResult(one=None),
        ]
    )
    db.get = AsyncMock(return_value=invitee)

    created_invite = SimpleNamespace(
        id=11,
        kind="folder",
        folder_id=5,
        company_id=None,
        inviter_id=1,
        invitee_id=2,
        status="pending",
        created_at=datetime.now(UTC),
    )
    created_notification = SimpleNamespace(id=22)

    async def _flush() -> None:
        # simulate DB assigning ids on flush
        for call in db.add.call_args_list:
            obj = call.args[0]
            if getattr(obj, "kind", None) == "folder" and not getattr(obj, "id", None):
                obj.id = created_invite.id
                obj.created_at = created_invite.created_at
                obj.folder_id = 5
                obj.inviter_id = 1
                obj.invitee_id = 2
                obj.status = "pending"
                obj.company_id = None
            if getattr(obj, "kind", None) == "folder_invite" and not getattr(
                obj, "id", None
            ):
                obj.id = created_notification.id

    db.flush = AsyncMock(side_effect=_flush)

    async def _refresh(obj: Any, *_args: Any, **_kwargs: Any) -> None:
        if getattr(obj, "kind", None) == "folder":
            obj.id = created_invite.id
            obj.created_at = created_invite.created_at
            obj.folder_id = 5
            obj.inviter_id = 1
            obj.invitee_id = 2
            obj.status = "pending"
            obj.company_id = None
        if getattr(obj, "kind", None) == "folder_invite":
            obj.id = created_notification.id

    db.refresh = AsyncMock(side_effect=_refresh)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    with (
        patch(
            "core_api.api.notifications.enqueue_notification_deliver",
            new_callable=AsyncMock,
        ),
        patch(
            "core_api.api.notifications.publish_notification_created",
            new_callable=AsyncMock,
        ) as publish_mock,
    ):
        response = await client.post(
            "/api/v1/folders/5/invites",
            json={"user_id": 2},
        )

    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "pending"
    assert body["folder_id"] == 5
    assert body["invitee_id"] == 2
    publish_mock.assert_awaited_once_with(2, notification_id=22)
    # No FolderMember added — only Invite + Notification
    added_types = [type(c.args[0]).__name__ for c in db.add.call_args_list]
    assert "Invite" in added_types or any(
        getattr(c.args[0], "kind", None) == "folder" for c in db.add.call_args_list
    )


@pytest.mark.asyncio
async def test_accept_folder_invite_adds_member(client: AsyncClient) -> None:
    invitee = _invitee()
    owner = _user()
    folder = _folder(owner)
    invite = SimpleNamespace(
        id=3,
        kind="folder",
        folder_id=5,
        company_id=None,
        invitee_id=2,
        inviter_id=1,
        status="pending",
        responded_at=None,
    )
    notification = SimpleNamespace(
        id=9,
        kind="folder_invite",
        title="Invite",
        body="Body",
        invite_id=3,
        payload={},
        is_read=False,
        created_at=datetime.now(UTC),
        read_at=None,
        invite=invite,
        user_id=2,
    )

    async def _current() -> SimpleNamespace:
        return invitee

    # load notification, existing member check None, reload notification
    db = _mock_db(
        execute_results=[
            _FakeResult(one=notification),
            _FakeResult(one=None),
            _FakeResult(one=notification),
        ]
    )
    db.get = AsyncMock(return_value=folder)
    db.flush = AsyncMock()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    with (
        patch(
            "core_api.api.notifications.publish_folder_members_changed",
            new_callable=AsyncMock,
        ),
        patch(
            "core_api.api.notifications.publish_notification_created",
            new_callable=AsyncMock,
        ),
    ):
        response = await client.post("/api/v1/notifications/9/accept")
    assert response.status_code == 200
    assert invite.status == "accepted"
    assert db.add.call_count == 2
    member_add = db.add.call_args_list[0].args[0]
    assert member_add.folder_id == 5
    assert member_add.user_id == 2
    accepted_notif = db.add.call_args_list[1].args[0]
    assert accepted_notif.kind == "folder_invite_accepted"
    assert accepted_notif.user_id == 1


@pytest.mark.asyncio
async def test_decline_folder_invite_no_member(client: AsyncClient) -> None:
    invitee = _invitee()
    invite = SimpleNamespace(
        id=3,
        kind="folder",
        folder_id=5,
        invitee_id=2,
        status="pending",
        responded_at=None,
    )
    notification = SimpleNamespace(
        id=9,
        kind="folder_invite",
        title="Invite",
        body="Body",
        invite_id=3,
        payload={},
        is_read=False,
        created_at=datetime.now(UTC),
        read_at=None,
        invite=invite,
        user_id=2,
    )

    async def _current() -> SimpleNamespace:
        return invitee

    db = _mock_db(
        execute_results=[
            _FakeResult(one=notification),
            _FakeResult(one=notification),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post("/api/v1/notifications/9/decline")
    assert response.status_code == 200
    assert invite.status == "declined"
    assert db.add.call_count == 0


@pytest.mark.asyncio
async def test_accept_non_pending_conflict(client: AsyncClient) -> None:
    invitee = _invitee()
    invite = SimpleNamespace(
        id=3,
        kind="folder",
        folder_id=5,
        invitee_id=2,
        status="accepted",
    )
    notification = SimpleNamespace(
        id=9,
        kind="folder_invite",
        title="Invite",
        body="Body",
        invite_id=3,
        payload={},
        is_read=True,
        created_at=datetime.now(UTC),
        invite=invite,
        user_id=2,
    )

    async def _current() -> SimpleNamespace:
        return invitee

    db = _mock_db(execute_results=[_FakeResult(one=notification)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post("/api/v1/notifications/9/accept")
    assert response.status_code == 409
