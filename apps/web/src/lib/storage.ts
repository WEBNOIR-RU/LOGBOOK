import type { Area, CalendarEvent, CompanyFolder, Document } from "../types";
import {
  ensureAreaCovers,
  ensureAreaSharing,
  ensureDocumentPins,
} from "./archive";
import { ensureDocumentsContent } from "./documentContent";

const ARCHIVE_KEY = "logbook.archive.v1";

interface ArchiveSnapshot {
  areas: Area[];
  documents: Document[];
}

function normalizeAreas(areas: Area[]): Area[] {
  return ensureAreaSharing(ensureAreaCovers(areas));
}

function normalizeDocuments(documents: Document[]): Document[] {
  return ensureDocumentsContent(ensureDocumentPins(documents));
}

/**
 * Для legacy-снимков без отчёта/транскрибации подставляет контент из seed.
 */
function hydrateDocumentContentFromSeed(
  stored: Document[],
  seed: Document[],
): Document[] {
  const seedById = new Map(seed.map((doc) => [doc.id, doc]));
  return stored.map((doc) => {
    const fromSeed = seedById.get(doc.id);
    if (!fromSeed) return doc;
    return {
      ...doc,
      reportMarkdown: doc.reportMarkdown ?? fromSeed.reportMarkdown,
      transcription: doc.transcription ?? fromSeed.transcription,
    };
  });
}

/**
 * Для legacy-снимков без `visibility` / `members` переносит shared-метаданные из seed.
 */
function hydrateSharingFromSeed(stored: Area[], seed: Area[]): Area[] {
  const seedById = new Map(seed.map((area) => [area.id, area]));

  return stored.map((area) => {
    const fromSeed = seedById.get(area.id);
    if (!fromSeed || fromSeed.visibility !== "shared") return area;

    const needsVisibility = area.visibility === undefined;
    const needsMembers =
      (!area.members || area.members.length === 0) &&
      Boolean(fromSeed.members?.length);

    if (!needsVisibility && !needsMembers) return area;

    return {
      ...area,
      ...(needsVisibility
        ? {
            visibility: fromSeed.visibility,
            origin: fromSeed.origin,
            memberCount: fromSeed.memberCount,
            ownerName: fromSeed.ownerName,
            subtitle: fromSeed.subtitle,
          }
        : {}),
      ...(needsMembers
        ? {
            members: fromSeed.members,
            memberCount: fromSeed.members?.length ?? area.memberCount,
          }
        : {}),
    };
  });
}

/** Для legacy-снимков без `pinned` переносит закрепление из seed. */
function hydratePinsFromSeed(stored: Area[], seed: Area[]): Area[] {
  const seedById = new Map(seed.map((area) => [area.id, area]));
  return stored.map((area) => {
    if ("pinned" in area) return area;
    const fromSeed = seedById.get(area.id);
    return fromSeed?.pinned ? { ...area, pinned: true } : area;
  });
}

function hydrateDocumentPinsFromSeed(
  stored: Document[],
  seed: Document[],
): Document[] {
  const seedById = new Map(seed.map((doc) => [doc.id, doc]));
  return stored.map((doc) => {
    if ("pinned" in doc) return doc;
    const fromSeed = seedById.get(doc.id);
    return fromSeed?.pinned ? { ...doc, pinned: true } : doc;
  });
}

/** Добавляет seed-папки, которых ещё нет в сохранённом снимке (по id). */
function mergeMissingSeedAreas(stored: Area[], seed: Area[]): Area[] {
  const knownIds = new Set(stored.map((area) => area.id));
  const missing = seed.filter((area) => !knownIds.has(area.id));
  if (missing.length === 0) return stored;
  return [...stored, ...missing];
}

function mergeMissingSeedDocuments(
  stored: Document[],
  seed: Document[],
): Document[] {
  const knownIds = new Set(stored.map((doc) => doc.id));
  const missing = seed.filter((doc) => !knownIds.has(doc.id));
  if (missing.length === 0) return stored;
  return [...stored, ...missing];
}

export function loadArchive(
  fallbackAreas: Area[],
  fallbackDocuments: Document[],
): ArchiveSnapshot {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (!raw) {
      return {
        areas: normalizeAreas(fallbackAreas),
        documents: normalizeDocuments(fallbackDocuments),
      };
    }

    const parsed = JSON.parse(raw) as Partial<ArchiveSnapshot>;
    if (!Array.isArray(parsed.areas) || !Array.isArray(parsed.documents)) {
      return {
        areas: normalizeAreas(fallbackAreas),
        documents: normalizeDocuments(fallbackDocuments),
      };
    }

    const mergedAreas = mergeMissingSeedAreas(
      parsed.areas as Area[],
      fallbackAreas,
    );

    return {
      areas: normalizeAreas(
        hydratePinsFromSeed(
          hydrateSharingFromSeed(mergedAreas, fallbackAreas),
          fallbackAreas,
        ),
      ),
      documents: normalizeDocuments(
        hydrateDocumentContentFromSeed(
          hydrateDocumentPinsFromSeed(
            mergeMissingSeedDocuments(
              parsed.documents as Document[],
              fallbackDocuments,
            ),
            fallbackDocuments,
          ),
          fallbackDocuments,
        ),
      ),
    };
  } catch {
    return {
      areas: normalizeAreas(fallbackAreas),
      documents: normalizeDocuments(fallbackDocuments),
    };
  }
}

export function saveArchive(areas: Area[], documents: Document[]): void {
  try {
    const snapshot: ArchiveSnapshot = { areas, documents };
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota / private mode errors.
  }
}

const CALENDAR_KEY = "logbook.calendar.v1";

function isValidEvent(value: unknown): value is CalendarEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Partial<CalendarEvent>;
  return (
    typeof event.id === "string" &&
    typeof event.title === "string" &&
    typeof event.time === "string" &&
    typeof event.status === "string" &&
    typeof event.dateKey === "string"
  );
}

export function loadCalendarEvents(
  fallback: CalendarEvent[],
): CalendarEvent[] {
  try {
    const raw = localStorage.getItem(CALENDAR_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return fallback;
    const events = parsed.filter(isValidEvent);
    return events.length > 0 ? events : fallback;
  } catch {
    return fallback;
  }
}

export function saveCalendarEvents(events: CalendarEvent[]): void {
  try {
    localStorage.setItem(CALENDAR_KEY, JSON.stringify(events));
  } catch {
    // Ignore quota / private mode errors.
  }
}

const COMPANY_DOCUMENTS_KEY = "logbook.company.documents.v1";
const COMPANY_FOLDERS_KEY = "logbook.company.folders.v1";
const COMPANY_CALENDAR_KEY = "logbook.company.calendar.v1";

function isValidCompanyFolder(value: unknown): value is CompanyFolder {
  if (!value || typeof value !== "object") return false;
  const folder = value as Partial<CompanyFolder>;
  return (
    typeof folder.id === "string" &&
    typeof folder.title === "string" &&
    typeof folder.role === "string" &&
    typeof folder.fileCount === "number"
  );
}

/**
 * Загружает папки корпоративного архива.
 */
export function loadCompanyFolders(fallback: CompanyFolder[]): CompanyFolder[] {
  try {
    const raw = localStorage.getItem(COMPANY_FOLDERS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return fallback;
    const folders = parsed.filter(isValidCompanyFolder);
    return folders.length > 0 ? folders : fallback;
  } catch {
    return fallback;
  }
}

export function saveCompanyFolders(folders: CompanyFolder[]): void {
  try {
    localStorage.setItem(COMPANY_FOLDERS_KEY, JSON.stringify(folders));
  } catch {
    // Ignore quota / private mode errors.
  }
}

/**
 * Загружает документы корпоративного архива.
 */
export function loadCompanyDocuments(fallback: Document[]): Document[] {
  try {
    const raw = localStorage.getItem(COMPANY_DOCUMENTS_KEY);
    if (!raw) return normalizeDocuments(fallback);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return normalizeDocuments(fallback);
    const stored = parsed.filter(
      (item): item is Document =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as Document).id === "string" &&
        typeof (item as Document).title === "string",
    );
    if (stored.length === 0) return normalizeDocuments(fallback);
    return normalizeDocuments(
      hydrateDocumentContentFromSeed(stored, fallback),
    );
  } catch {
    return normalizeDocuments(fallback);
  }
}

export function saveCompanyDocuments(documents: Document[]): void {
  try {
    localStorage.setItem(COMPANY_DOCUMENTS_KEY, JSON.stringify(documents));
  } catch {
    // Ignore quota / private mode errors.
  }
}

export function loadCompanyCalendarEvents(
  fallback: CalendarEvent[],
): CalendarEvent[] {
  try {
    const raw = localStorage.getItem(COMPANY_CALENDAR_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return fallback;
    const events = parsed.filter(isValidEvent);
    return events.length > 0 ? events : fallback;
  } catch {
    return fallback;
  }
}

export function saveCompanyCalendarEvents(events: CalendarEvent[]): void {
  try {
    localStorage.setItem(COMPANY_CALENDAR_KEY, JSON.stringify(events));
  } catch {
    // Ignore quota / private mode errors.
  }
}
