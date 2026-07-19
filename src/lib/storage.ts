import type { Area, Document } from "../types";
import { ensureAreaCovers, ensureAreaSharing } from "./archive";

const ARCHIVE_KEY = "logbook.archive.v1";

interface ArchiveSnapshot {
  areas: Area[];
  documents: Document[];
}

function normalizeAreas(areas: Area[]): Area[] {
  return ensureAreaSharing(ensureAreaCovers(areas));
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
      return { areas: normalizeAreas(fallbackAreas), documents: fallbackDocuments };
    }

    const parsed = JSON.parse(raw) as Partial<ArchiveSnapshot>;
    if (!Array.isArray(parsed.areas) || !Array.isArray(parsed.documents)) {
      return { areas: normalizeAreas(fallbackAreas), documents: fallbackDocuments };
    }

    const mergedAreas = mergeMissingSeedAreas(
      parsed.areas as Area[],
      fallbackAreas,
    );

    return {
      areas: normalizeAreas(hydrateSharingFromSeed(mergedAreas, fallbackAreas)),
      documents: mergeMissingSeedDocuments(
        parsed.documents as Document[],
        fallbackDocuments,
      ),
    };
  } catch {
    return { areas: normalizeAreas(fallbackAreas), documents: fallbackDocuments };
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
