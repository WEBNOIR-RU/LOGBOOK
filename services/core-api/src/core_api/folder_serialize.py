"""Shared folder response serialization."""

from __future__ import annotations

from core_api.folder_access import (
    folder_visibility,
    member_role_slug,
    user_display_name,
)
from core_api.models import Folder
from core_api.schemas import FolderMemberOut, FolderOut


def serialize_folder(
    folder: Folder,
    viewer_id: int,
    *,
    pinned: bool = False,
) -> FolderOut:
    """Build FolderOut with derived visibility/origin for the viewer."""
    members_out: list[FolderMemberOut] = []
    for membership in folder.members:
        member_user = membership.user
        members_out.append(
            FolderMemberOut(
                id=member_user.id,
                login=member_user.login,
                email=member_user.email,
                name=user_display_name(member_user),
                role=member_role_slug(membership.role_id),
                avatar_url=member_user.avatar_url,
            )
        )

    owner = folder.owner
    owner_name = user_display_name(owner) if owner is not None else ""
    is_owner = folder.owner_id == viewer_id
    visibility = folder_visibility(folder.members)

    return FolderOut(
        id=folder.id,
        workspace_id=folder.workspace_id,
        title=folder.title,
        subtitle=getattr(folder, "subtitle", "") or "",
        color_key=folder.color_key,
        sort_order=folder.sort_order,
        created_at=folder.created_at,
        owner_id=folder.owner_id,
        owner_name=owner_name,
        visibility=visibility,
        origin="owned" if is_owner else "invited",
        member_count=max(len(folder.members), 1),
        members=members_out,
        pinned=pinned,
    )
