import type { Area, Document } from "../types";
import { ensureAreaCovers } from "./archive";

const ARCHIVE_KEY = "logbook.archive.v1";

interface ArchiveSnapshot {
  areas: Area[];
  documents: Document[];
}

export function loadArchive(
  fallbackAreas: Area[],
  fallbackDocuments: Document[],
): ArchiveSnapshot {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (!raw) {
      return { areas: fallbackAreas, documents: fallbackDocuments };
    }

    const parsed = JSON.parse(raw) as Partial<ArchiveSnapshot>;
    if (!Array.isArray(parsed.areas) || !Array.isArray(parsed.documents)) {
      return { areas: fallbackAreas, documents: fallbackDocuments };
    }

    return {
      areas: ensureAreaCovers(parsed.areas as Area[]),
      documents: parsed.documents as Document[],
    };
  } catch {
    return { areas: fallbackAreas, documents: fallbackDocuments };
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
