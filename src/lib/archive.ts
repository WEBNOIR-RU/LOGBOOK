import { pickFolderCover, pickRandomFolderCover } from "../data/folderCovers";
import type { Area, Document, DocumentTag } from "../types";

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

export function createEmptyArea(
  title: string,
  subtitle: string,
  coverUrl?: string,
): Area {
  return {
    id: generateId("area"),
    title: title.trim(),
    subtitle: subtitle.trim() || "Новая",
    fileCount: 0,
    previewDocs: [],
    coverUrl: coverUrl ?? pickRandomFolderCover(),
  };
}

/** Дополняет обложкой папки и мигрирует на актуальный набор файлов. */
export function ensureAreaCovers(areas: Area[]): Area[] {
  return areas.map((area, index) => {
    if (area.coverUrl?.includes("?v2")) return area;
    return { ...area, coverUrl: pickFolderCover(index) };
  });
}

export function createDocument(
  title: string,
  areaId: string | null,
  tag: DocumentTag,
): Document {
  return {
    id: generateId("doc"),
    dateLabel: formatDateLabel(),
    title: title.trim(),
    tag,
    ...(areaId ? { areaId } : {}),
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
