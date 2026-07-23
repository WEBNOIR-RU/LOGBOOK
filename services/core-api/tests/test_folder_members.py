"""Tests for folder members, user search, and shared folder access."""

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
from core_api.folder_access import ROLE_MEMBER, ROLE_OWNER
from core_api.main import app
from core_api.settings import Settings, get_settings

TEST_SETTINGS = Settings(
    jwt_secret="test-secret-for-folder-members",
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


def _member_user(**overrides: Any) -> SimpleNamespace:
    return _user(
        id=2,
        login="LB_MEMBER2",
        email="member@example.com",
        name="Участник",
        surname="Два",
        **overrides,
    )


def _workspace(**overrides: Any) -> SimpleNamespace:
    base = {
        "id": 10,
        "title": "Main",
        "slug": "main",
        "company_id": 1,
        "owner_id": 1,
        "created_at": datetime.now(UTC),
        "updated_at": datetime.now(UTC),
    }
    base.update(overrides)
    return SimpleNamespace(**base)


def _folder_member(
    user: SimpleNamespace,
    *,
    role_id: int = ROLE_MEMBER,
    folder_id: int = 5,
) -> SimpleNamespace:
    return SimpleNamespace(
        folder_id=folder_id,
        user_id=user.id,
        role_id=role_id,
        joined_at=datetime.now(UTC),
        user=user,
    )


def _folder(
    owner: SimpleNamespace,
    members: list[SimpleNamespace],
    **overrides: Any,
) -> SimpleNamespace:
    base = {
        "id": 5,
        "workspace_id": 10,
        "owner_id": owner.id,
        "owner": owner,
        "title": "Sprint",
        "color_key": "blue",
        "sort_order": 0,
        "created_at": datetime.now(UTC),
        "members": members,
    }
    base.update(overrides)
    return SimpleNamespace(**base)


@pytest.fixture
def override_settings() -> Generator[None, None, None]:
    app.dependency_overrides[get_settings] = lambda: TEST_SETTINGS
    yield
    app.dependency_overrides.pop(get_settings, None)


@pytest.fixture
async def client(override_settings: None) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


def _mock_db(*, execute_results: list[_FakeResult] | None = None) -> MagicMock:
    db = MagicMock()
    results = execute_results or []
    db.execute = AsyncMock(side_effect=results)
    db.commit = AsyncMock()
    db.refresh = AsyncMock()
    db.flush = AsyncMock()
    db.delete = AsyncMock()
    db.add = MagicMock()
    db.get = AsyncMock(return_value=None)
    return db


@pytest.mark.asyncio
async def test_search_users(client: AsyncClient) -> None:
    me = _user()
    hit = _member_user()

    async def _current() -> SimpleNamespace:
        return me

    db = _mock_db(execute_results=[_FakeResult(many=[hit])])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/users/search", params={"q": "member"})
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["login"] == "LB_MEMBER2"
    assert body[0]["email"] == "member@example.com"


@pytest.mark.asyncio
async def test_list_folders_marks_shared(client: AsyncClient) -> None:
    owner = _user()
    invitee = _member_user()
    members = [
        _folder_member(owner, role_id=ROLE_OWNER),
        _folder_member(invitee, role_id=ROLE_MEMBER),
    ]
    folder = _folder(owner, members)

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(
        execute_results=[
            _FakeResult(one=_workspace()),
            _FakeResult(many=[folder]),
            _FakeResult(many=[]),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/workspaces/10/folders")
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["visibility"] == "shared"
    assert body[0]["origin"] == "owned"
    assert body[0]["member_count"] == 2
    assert len(body[0]["members"]) == 2


@pytest.mark.asyncio
async def test_add_folder_member(client: AsyncClient) -> None:
    owner = _user()
    invitee = _member_user()
    owner_row = _folder_member(owner, role_id=ROLE_OWNER)
    folder = _folder(owner, [owner_row])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])
    db.get = AsyncMock(return_value=invitee)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/folders/5/members",
        json={"user_id": 2},
    )
    assert response.status_code == 201
    assert response.json()["id"] == 2
    assert response.json()["role"] == "member"
    assert len(folder.members) == 2
    assert db.commit.await_count == 1


@pytest.mark.asyncio
async def test_add_member_conflict(client: AsyncClient) -> None:
    owner = _user()
    invitee = _member_user()
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            _folder_member(invitee, role_id=ROLE_MEMBER),
        ],
    )

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/folders/5/members",
        json={"user_id": 2},
    )
    assert response.status_code == 409


@pytest.mark.asyncio
async def test_remove_folder_member(client: AsyncClient) -> None:
    owner = _user()
    invitee = _member_user()
    membership = _folder_member(invitee, role_id=ROLE_MEMBER)
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            membership,
        ],
    )

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    with patch(
        "core_api.api.folders.publish_folder_members_changed",
        new_callable=AsyncMock,
    ):
        response = await client.delete("/api/v1/folders/5/members/2")
    assert response.status_code == 204
    assert db.delete.await_count == 1


@pytest.mark.asyncio
async def test_remove_owner_forbidden(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/folders/5/members/1")
    assert response.status_code == 400


@pytest.mark.asyncio
async def test_leave_folder(client: AsyncClient) -> None:
    owner = _user()
    member = _member_user()
    membership = _folder_member(member, role_id=ROLE_MEMBER)
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            membership,
        ],
    )

    async def _current() -> SimpleNamespace:
        return member

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    with patch(
        "core_api.api.folders.publish_folder_members_changed",
        new_callable=AsyncMock,
    ):
        response = await client.post("/api/v1/folders/5/leave")
    assert response.status_code == 204
    assert db.delete.await_count == 1


@pytest.mark.asyncio
async def test_delete_folder_owner(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    with patch(
        "core_api.api.folders.publish_folder_members_changed",
        new_callable=AsyncMock,
    ):
        response = await client.delete("/api/v1/folders/5")
    assert response.status_code == 204
    db.delete.assert_awaited_once_with(folder)
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_delete_folder_non_owner_forbidden(client: AsyncClient) -> None:
    owner = _user()
    member = _member_user()
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            _folder_member(member, role_id=ROLE_MEMBER),
        ],
    )

    async def _current() -> SimpleNamespace:
        return member

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.delete("/api/v1/folders/5")
    assert response.status_code == 403
    db.delete.assert_not_awaited()


@pytest.mark.asyncio
async def test_leave_folder_owner_transfers_ownership(client: AsyncClient) -> None:
    owner = _user()
    member = _member_user()
    owner_membership = _folder_member(owner, role_id=ROLE_OWNER)
    member_membership = _folder_member(member, role_id=ROLE_MEMBER)
    folder = _folder(
        owner,
        [owner_membership, member_membership],
    )

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    with patch(
        "core_api.api.folders.publish_folder_members_changed",
        new_callable=AsyncMock,
    ):
        response = await client.post("/api/v1/folders/5/leave")

    assert response.status_code == 204
    assert folder.owner_id == member.id
    assert member_membership.role_id == ROLE_OWNER
    db.delete.assert_awaited_once_with(owner_membership)
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_leave_folder_owner_forbidden(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post("/api/v1/folders/5/leave")
    assert response.status_code == 400


@pytest.mark.asyncio
async def test_create_folder(client: AsyncClient) -> None:
    owner = _user()
    created = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)], id=99)

    async def _current() -> SimpleNamespace:
        return owner

    async def _flush() -> None:
        pass

    db = _mock_db(
        execute_results=[
            _FakeResult(one=_workspace()),
            _FakeResult(one=created),
        ]
    )
    db.flush = AsyncMock(side_effect=_flush)

    # After flush, folder.id must be set for membership
    def _add(obj: Any) -> None:
        if hasattr(obj, "workspace_id") and getattr(obj, "id", None) is None:
            obj.id = 99

    db.add = MagicMock(side_effect=_add)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/workspaces/10/folders",
        json={"title": "Новая", "color_key": "green"},
    )
    assert response.status_code == 201
    assert response.json()["title"] == "Sprint"  # from mocked reload
    assert response.json()["visibility"] == "private"
    assert response.json()["origin"] == "owned"


@pytest.mark.asyncio
async def test_list_folder_members(client: AsyncClient) -> None:
    owner = _user()
    invitee = _member_user()
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            _folder_member(invitee, role_id=ROLE_MEMBER),
        ],
    )

    async def _current() -> SimpleNamespace:
        return invitee

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/folders/5/members")
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 2
    roles = {item["id"]: item["role"] for item in body}
    assert roles[1] == "owner"
    assert roles[2] == "member"


@pytest.mark.asyncio
async def test_list_folder_members_forbidden_for_stranger(
    client: AsyncClient,
) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])
    stranger = _user(id=9, login="LB_STRANGE", email="x@example.com")

    async def _current() -> SimpleNamespace:
        return stranger

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/folders/5/members")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_list_folders_invited_origin(client: AsyncClient) -> None:
    owner = _user()
    invitee = _member_user()
    # Invitee's own workspace is 20; shared folder lives in workspace 10
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            _folder_member(invitee, role_id=ROLE_MEMBER),
        ],
        workspace_id=10,
    )

    async def _current() -> SimpleNamespace:
        return invitee

    db = _mock_db(
        execute_results=[
            _FakeResult(one=_workspace(id=20, owner_id=2)),
            _FakeResult(many=[folder]),
            _FakeResult(many=[]),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/workspaces/20/folders")
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["origin"] == "invited"
    assert body[0]["visibility"] == "shared"
    assert body[0]["workspace_id"] == 10


@pytest.mark.asyncio
async def test_list_folders_private_when_only_owner(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(
        execute_results=[
            _FakeResult(one=_workspace()),
            _FakeResult(many=[folder]),
            _FakeResult(many=[]),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/workspaces/10/folders")
    assert response.status_code == 200
    assert response.json()[0]["visibility"] == "private"
    assert response.json()[0]["member_count"] == 1


@pytest.mark.asyncio
async def test_add_member_cannot_add_self(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/folders/5/members",
        json={"user_id": 1},
    )
    assert response.status_code == 400
    assert "yourself" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_add_member_forbidden_for_non_owner(client: AsyncClient) -> None:
    owner = _user()
    invitee = _member_user()
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            _folder_member(invitee, role_id=ROLE_MEMBER),
        ],
    )

    async def _current() -> SimpleNamespace:
        return invitee

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/folders/5/members",
        json={"user_id": 9},
    )
    assert response.status_code == 403


@pytest.mark.asyncio
async def test_add_member_user_not_found(client: AsyncClient) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])

    async def _current() -> SimpleNamespace:
        return owner

    db = _mock_db(execute_results=[_FakeResult(one=folder)])
    db.get = AsyncMock(return_value=None)

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.post(
        "/api/v1/folders/5/members",
        json={"user_id": 404},
    )
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_list_folder_documents(client: AsyncClient) -> None:
    owner = _user()
    invitee = _member_user()
    folder = _folder(
        owner,
        [
            _folder_member(owner, role_id=ROLE_OWNER),
            _folder_member(invitee, role_id=ROLE_MEMBER),
        ],
    )
    now = datetime.now(UTC)
    doc = SimpleNamespace(
        id=77,
        workspace_id=10,
        folder_id=5,
        title="Протокол",
        status="ready",
        created_at=now,
        updated_at=now,
        report_type_id=None,
        report=SimpleNamespace(id=1),
        assets=[SimpleNamespace(id=1)],
    )

    async def _current() -> SimpleNamespace:
        return invitee

    db = _mock_db(
        execute_results=[
            _FakeResult(one=folder),
            _FakeResult(many=[doc]),
            _FakeResult(many=[]),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/folders/5/documents")
    assert response.status_code == 200
    body = response.json()
    assert len(body) == 1
    assert body[0]["id"] == 77
    assert body[0]["has_report"] is True
    assert body[0]["asset_count"] == 1


@pytest.mark.asyncio
async def test_list_folder_documents_forbidden_for_stranger(
    client: AsyncClient,
) -> None:
    owner = _user()
    folder = _folder(owner, [_folder_member(owner, role_id=ROLE_OWNER)])
    stranger = _user(id=9, login="LB_STRANGE", email="x@example.com")

    async def _current() -> SimpleNamespace:
        return stranger

    db = _mock_db(execute_results=[_FakeResult(one=folder)])

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/folders/5/documents")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_get_document_via_folder_membership(client: AsyncClient) -> None:
    """Invitee from another workspace can open a document in a shared folder."""
    invitee = _member_user()
    now = datetime.now(UTC)
    document = SimpleNamespace(
        id=77,
        workspace_id=10,
        folder_id=5,
        title="Протокол",
        status="ready",
        created_at=now,
        updated_at=now,
        report_type_id=None,
        creator_id=1,
        transcription=None,
        report=None,
    )

    async def _current() -> SimpleNamespace:
        return invitee

    # 1) load document, 2) workspace member check → None, 3) folder member check → ok
    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=None),
            _FakeResult(one=invitee.id),
            _FakeResult(many=[]),
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/documents/77")
    assert response.status_code == 200
    assert response.json()["id"] == 77
    assert response.json()["folder_id"] == 5


@pytest.mark.asyncio
async def test_get_document_forbidden_without_access(client: AsyncClient) -> None:
    stranger = _user(id=9, login="LB_STRANGE", email="x@example.com")
    now = datetime.now(UTC)
    document = SimpleNamespace(
        id=77,
        workspace_id=10,
        folder_id=5,
        title="Секрет",
        status="ready",
        created_at=now,
        updated_at=now,
        report_type_id=None,
        creator_id=1,
        transcription=None,
        report=None,
    )

    async def _current() -> SimpleNamespace:
        return stranger

    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=None),  # not workspace member
            _FakeResult(one=None),  # not folder member
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/documents/77")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_get_document_ws_member_without_folder_access(
    client: AsyncClient,
) -> None:
    """Workspace member who is not in folder_members cannot open the doc."""
    ws_user = _user(id=3, login="LB_WSUSER", email="ws@example.com")
    now = datetime.now(UTC)
    document = SimpleNamespace(
        id=77,
        workspace_id=10,
        folder_id=5,
        title="Чужая папка",
        status="ready",
        created_at=now,
        updated_at=now,
        report_type_id=None,
        creator_id=1,
        transcription=None,
        report=None,
    )

    async def _current() -> SimpleNamespace:
        return ws_user

    db = _mock_db(
        execute_results=[
            _FakeResult(one=document),
            _FakeResult(one=ws_user.id),  # is workspace member
            _FakeResult(one=None),  # not folder member
        ]
    )

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/documents/77")
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_search_users_short_query_rejected(client: AsyncClient) -> None:
    me = _user()

    async def _current() -> SimpleNamespace:
        return me

    db = _mock_db()

    async def _get_db() -> AsyncIterator[MagicMock]:
        yield db

    app.dependency_overrides[get_current_user] = _current
    app.dependency_overrides[get_db] = _get_db

    response = await client.get("/api/v1/users/search", params={"q": "a"})
    assert response.status_code == 422
