import { pickFolderCover, pickRandomFolderCover } from "../data/folderCovers";
import type {
  Area,
  CompanyFolder,
  Document,
  DocumentTag,
  FolderMember,
  FolderOrigin,
} from "../types";
import {
  defaultReportMarkdown,
  defaultTranscription,
} from "./documentContent";

const MONTHS = [
  "Янв",
  "Фев",
  "Мар",
  "Апр",
  "Май",
  "Июн",
  "Июл",
  "Авг",
  "Сен",
  "Окт",
  "Ноя",
  "Дек",
];

export function generateId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatDateLabel(date = new Date()) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function syncAreaFileCounts(areas: Area[], documents: Document[]): Area[] {
  return areas.map((area) => {
    const areaDocs = documents.filter((doc) => doc.areaId === area.id);

    return {
      ...area,
      fileCount: areaDocs.length,
      previewDocs: areaDocs.slice(0, 3).map((doc) => ({
        title: doc.title,
        hasLines: true,
      })),
    };
  });
}

/** Обновляет счётчики файлов в папках компании по документам архива. */
export function syncCompanyFolderFileCounts<
  T extends { id: string; fileCount: number },
>(folders: T[], documents: Document[]): T[] {
  return folders.map((folder) => ({
    ...folder,
    fileCount: documents.filter((doc) => doc.companyFolderId === folder.id)
      .length,
  }));
}

export function createEmptyArea(
  title: string,
  subtitle: string,
  coverUrl?: string,
): Area {
  const customSubtitle = subtitle.trim();
  return {
    id: generateId("area"),
    title: title.trim(),
    customSubtitle,
    subtitle: customSubtitle || "Пустая папка",
    fileCount: 0,
    previewDocs: [],
    coverUrl: coverUrl ?? pickRandomFolderCover(),
    visibility: "private",
    origin: "owned",
    pinned: false,
  };
}

/** Resolve card caption from custom text or folder stats. */
export function resolveAreaSubtitle(area: {
  customSubtitle?: string;
  fileCount: number;
  visibility: Area["visibility"];
  memberCount?: number;
}): string {
  const custom = (area.customSubtitle ?? "").trim();
  if (custom) return custom;
  if (area.fileCount > 0) return `${area.fileCount} файлов`;
  if (area.visibility === "shared") {
    return formatMemberSubtitle(area.memberCount ?? 1);
  }
  return "Пустая папка";
}

/** Закреплённые элементы выше остальных, порядок внутри групп сохраняется. */
export function sortByPinned<T extends { pinned?: boolean }>(items: T[]): T[] {
  return [...items].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
}

/** Название папки при объединении двух файлов на главной. */
export function suggestMergedFolderTitle(
  firstTitle: string,
  secondTitle: string,
): string {
  const base = firstTitle.trim() || secondTitle.trim() || "Новая папка";
  if (base.length <= 28) return base;
  return `${base.slice(0, 28).trimEnd()}…`;
}

/** Дополняет обложкой папки и мигрирует на актуальный набор файлов. */
export function ensureAreaCovers(areas: Area[]): Area[] {
  return areas.map((area, index) => {
    if (area.coverUrl?.includes("?v2")) return area;
    return { ...area, coverUrl: pickFolderCover(index) };
  });
}

function memberInitials(name: string): string {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function getMemberInitials(name: string): string {
  return memberInitials(name);
}

/** Миграция старых снимков без полей sharing. */
export function ensureAreaSharing(areas: Area[]): Area[] {
  return areas.map((area) => {
    const visibility = area.visibility === "shared" ? "shared" : "private";
    const origin: FolderOrigin =
      area.origin === "invited" || area.origin === "owned"
        ? area.origin
        : "owned";
    const members = Array.isArray(area.members) ? area.members : undefined;
    const memberCount = members?.length ?? area.memberCount ?? 1;

    return {
      ...area,
      visibility,
      origin,
      pinned: Boolean(area.pinned),
      ...(visibility === "shared"
        ? {
            memberCount,
            ...(members ? { members } : {}),
            ...(area.ownerName ? { ownerName: area.ownerName } : {}),
          }
        : {}),
    };
  });
}

/** Миграция документов без поля pinned. */
export function ensureDocumentPins(documents: Document[]): Document[] {
  return documents.map((doc) => ({
    ...doc,
    pinned: Boolean(doc.pinned),
  }));
}

export function shareArea(area: Area, inviteHandle: string): Area {
  const handle = inviteHandle.trim();
  let existingMembers = area.members ?? [];

  if (existingMembers.length === 0 && area.visibility !== "shared") {
    existingMembers = [
      {
        id: generateId("fm"),
        name: "Вы",
        role: "owner",
      },
    ];
  }

  const nextMembers: FolderMember[] = handle
    ? [
        ...existingMembers,
        {
          id: generateId("fm"),
          name: handle,
          role: "member",
        },
      ]
    : existingMembers;
  const nextCount = Math.max(nextMembers.length, 1);

  return {
    ...area,
    visibility: "shared",
    origin: area.origin === "invited" ? "invited" : "owned",
    memberCount: nextCount,
    members: nextMembers,
    subtitle: formatMemberSubtitle(nextCount),
  };
}

/** Удаляет участника из общей папки. Владельца удалить нельзя. */
export function removeAreaMember(area: Area, memberId: string): Area {
  if (area.origin === "invited") {
    return area;
  }

  const existingMembers = area.members ?? [];
  const target = existingMembers.find((member) => member.id === memberId);
  if (!target || target.role === "owner") {
    return area;
  }

  const nextMembers = existingMembers.filter((member) => member.id !== memberId);
  const nextCount = Math.max(nextMembers.length, 1);

  return {
    ...area,
    members: nextMembers,
    memberCount: nextCount,
    subtitle: formatMemberSubtitle(nextCount),
  };
}

export function formatMemberCount(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} участник`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} участника`;
  }
  return `${count} участников`;
}

export function formatMemberSubtitle(count: number): string {
  return formatMemberCount(count);
}

export function getAreaDisplaySubtitle(area: Area): string {
  if (area.visibility !== "shared") {
    return area.subtitle || "Личная";
  }

  return formatMemberCount(area.memberCount ?? 1);
}

export function createDocument(
  title: string,
  areaId: string | null,
  tag: DocumentTag,
): Document {
  const trimmed = title.trim();
  return {
    id: generateId("doc"),
    dateLabel: formatDateLabel(),
    title: trimmed,
    tag,
    reportMarkdown: defaultReportMarkdown(trimmed, tag),
    transcription: defaultTranscription(trimmed),
    ...(areaId ? { areaId } : {}),
  };
}

/** Документ корпоративного архива (папка опциональна — без неё файл на главной). */
export function createCompanyDocument(
  title: string,
  companyFolderId: string | null,
  tag: DocumentTag,
): Document {
  const trimmed = title.trim();
  return {
    id: generateId("cdoc"),
    dateLabel: formatDateLabel(),
    title: trimmed,
    tag,
    reportMarkdown: defaultReportMarkdown(trimmed, tag),
    transcription: defaultTranscription(trimmed),
    ...(companyFolderId ? { companyFolderId } : {}),
  };
}

/** Новая папка в корпоративном архиве. */
export function createCompanyFolder(
  title: string,
  teamLabel?: string,
  coverUrl?: string,
): CompanyFolder {
  return {
    id: generateId("cf"),
    title: title.trim() || "Новая папка",
    teamLabel: teamLabel?.trim() || "Команда",
    role: "admin",
    fileCount: 0,
    coverUrl: coverUrl ?? pickRandomFolderCover(),
  };
}

export function moveDocument(
  documents: Document[],
  documentId: string,
  targetAreaId: string | null,
): Document[] {
  return documents.map((doc) => {
    if (doc.id !== documentId) return doc;

    const nextAreaId = targetAreaId ?? undefined;
    if (doc.areaId === nextAreaId) return doc;

    return { ...doc, areaId: nextAreaId };
  });
}
