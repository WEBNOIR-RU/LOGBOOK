/** Map core-api DTOs onto LOGBOOK UI archive models. */

import type { Area, Document, DocumentTag, User } from "../types";
import { pickFolderCover } from "../data/folderCovers";
import type {
  ApiDocumentDetail,
  ApiDocumentListItem,
  ApiFolder,
  ApiMe,
} from "./api";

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
    avatarUrl: me.avatar_url || fallback.avatarUrl,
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

export function mapFoldersToAreas(
  folders: ApiFolder[],
  documents: ApiDocumentListItem[],
): Area[] {
  return folders.map((folder, index) => {
    const docs = documents.filter((doc) => doc.folder_id === folder.id);
    const previewDocs = docs.slice(0, 3).map((doc) => ({
      title: doc.title,
      hasLines: doc.status === "ready",
    }));

    return {
      id: String(folder.id),
      title: folder.title,
      subtitle: docs.length > 0 ? `${docs.length} файлов` : "Пустая папка",
      fileCount: docs.length,
      previewDocs:
        previewDocs.length > 0
          ? previewDocs
          : [{ title: "Пусто", hasLines: false }],
      coverUrl: coverFromColorKey(folder.color_key, index),
      visibility: "private",
      origin: "owned",
    };
  });
}

export function mapDocumentListItem(doc: ApiDocumentListItem): Document {
  return {
    id: String(doc.id),
    dateLabel: formatDateLabel(doc.created_at),
    title: doc.title,
    tag: STATUS_TAG[doc.status] ?? "Заметка",
    areaId: doc.folder_id != null ? String(doc.folder_id) : undefined,
  };
}

export function mapDocumentDetail(detail: ApiDocumentDetail): Document {
  const base = mapDocumentListItem(detail);
  return {
    ...base,
    transcription: detail.transcription?.text ?? undefined,
    reportMarkdown: detail.report?.content_markdown ?? undefined,
  };
}
