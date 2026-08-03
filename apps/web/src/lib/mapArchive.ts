/** Map core-api DTOs onto LOGBOOK UI archive models. */

import type {
  Area,
  CompanyMember,
  Document,
  DocumentTag,
  FolderMember,
  User,
} from "../types";
import { pickFolderCover } from "../data/folderCovers";
import { formatMemberSubtitle } from "./archive";

export { colorKeyFromCoverUrl } from "../data/folderCovers";
import type {
  ApiCompanyMember,
  ApiDocumentDetail,
  ApiDocumentListItem,
  ApiFolder,
  ApiFolderMember,
  ApiMe,
} from "./api";

/** Minimal user fallback when mapping API profile fields. */
export const EMPTY_USER: User = {
  name: "",
  fullName: "",
  givenName: "",
  surname: "",
  email: "",
  login: "",
  plan: "FREE",
  avatarUrl: "",
  linkedAccounts: [],
};

const STATUS_TAG: Record<string, DocumentTag> = {
  ready: "Протокол",
  draft: "Заметка",
  uploaded: "Заметка",
  processing: "Отчёт",
};

function coverFromColorKey(colorKey: string, index: number): string {
  const match = /(\d+)/.exec(colorKey);
  if (match) {
    return pickFolderCover(Number.parseInt(match[1], 10) - 1);
  }
  return pickFolderCover(index);
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function mapFolderMember(member: ApiFolderMember): FolderMember {
  return {
    id: String(member.id),
    name: member.name || member.login,
    role: member.role,
    avatarUrl: member.avatar_url || undefined,
  };
}

export function mapApiCompanyMember(member: ApiCompanyMember): CompanyMember {
  return {
    id: String(member.user_id),
    name: member.name,
    role: member.role === "member" ? "member" : "admin",
    department: member.department ?? undefined,
  };
}

export function mapMeToUser(me: ApiMe, fallback: User): User {
  const givenName = (me.name ?? "").trim();
  const surname = (me.surname ?? "").trim();
  const fullName = [givenName, surname].filter(Boolean).join(" ").trim();
  const shortName =
    givenName && surname
      ? `${givenName[0]}. ${surname}`
      : fullName || fallback.name;

  return {
    ...fallback,
    name: shortName,
    givenName: givenName || fallback.givenName,
    surname: surname || fallback.surname,
    fullName: fullName || fallback.fullName,
    email: me.email,
    login: me.login || fallback.login,
    avatarUrl: me.avatar_url ?? "",
    plan:
      me.plan_id === 1
        ? "FREE"
        : me.plan_id === 2
          ? "START"
          : me.plan_id === 3
            ? "PROFI"
            : me.plan_id === 5
              ? "OWNER"
              : `PLAN-${me.plan_id}`,
  };
}

export function mapFolderToArea(
  folder: ApiFolder,
  documents: ApiDocumentListItem[],
  index = 0,
): Area {
  const docs = documents.filter((doc) => doc.folder_id === folder.id);
  const previewDocs = docs.slice(0, 3).map((doc) => ({
    title: doc.title,
    hasLines: doc.status === "ready",
  }));
  const memberCount = folder.member_count ?? folder.members?.length ?? 1;
  const visibility = folder.visibility ?? "private";
  const origin = folder.origin ?? "owned";

  const customSubtitle = (folder.subtitle ?? "").trim();
  let subtitle: string;
  if (customSubtitle) {
    subtitle = customSubtitle;
  } else if (docs.length > 0) {
    subtitle = `${docs.length} файлов`;
  } else if (visibility === "shared") {
    subtitle = formatMemberSubtitle(memberCount);
  } else {
    subtitle = "Пустая папка";
  }

  return {
    id: String(folder.id),
    title: folder.title,
    subtitle,
    customSubtitle,
    fileCount: docs.length,
    previewDocs:
      previewDocs.length > 0
        ? previewDocs
        : [{ title: "Пусто", hasLines: false }],
    coverUrl: coverFromColorKey(folder.color_key, index),
    visibility,
    origin,
    ownerName: folder.owner_name || undefined,
    memberCount,
    members: (folder.members ?? []).map(mapFolderMember),
    pinned: folder.pinned ?? false,
    workspaceId: folder.workspace_id,
  };
}

export function mapFoldersToAreas(
  folders: ApiFolder[],
  documents: ApiDocumentListItem[],
): Area[] {
  return folders.map((folder, index) =>
    mapFolderToArea(folder, documents, index),
  );
}

export function mapDocumentListItem(doc: ApiDocumentListItem): Document {
  return {
    id: String(doc.id),
    dateLabel: formatDateLabel(doc.created_at),
    title: doc.title,
    tag: STATUS_TAG[doc.status] ?? "Заметка",
    areaId: doc.folder_id != null ? String(doc.folder_id) : undefined,
    createdAt: doc.created_at,
    hasReport: doc.has_report ?? false,
    assetCount: doc.asset_count ?? 0,
    apiStatus: doc.status,
    pinned: doc.pinned ?? false,
    workspaceId: doc.workspace_id,
  };
}

/**
 * List endpoints omit transcription/report bodies. When refreshing the archive
 * (e.g. on tab resume), keep previously loaded detail fields so an open report
 * does not flash as empty.
 */
export function mergeDocumentsPreservingDetail(
  current: Document[],
  listItems: Document[],
): Document[] {
  const byId = new Map(current.map((doc) => [doc.id, doc]));
  return listItems.map((item) => {
    const existing = byId.get(item.id);
    if (!existing) return item;
    const reportMarkdown = existing.reportMarkdown;
    const transcription = existing.transcription;
    return {
      ...item,
      transcription,
      reportMarkdown,
      hasReport:
        item.hasReport ||
        existing.hasReport ||
        Boolean(reportMarkdown?.trim()),
    };
  });
}

export function mapDocumentDetail(detail: ApiDocumentDetail): Document {
  const base = mapDocumentListItem(detail);
  return {
    ...base,
    transcription: detail.transcription?.text ?? undefined,
    reportMarkdown: detail.report?.content_markdown ?? undefined,
    hasReport: Boolean(detail.report?.content_markdown) || base.hasReport,
    apiStatus: detail.status,
  };
}
