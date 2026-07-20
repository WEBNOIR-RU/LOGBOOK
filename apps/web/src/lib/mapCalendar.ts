/** Map core-api calendar DTOs onto UI CalendarEvent / day records. */

import type {
  CalendarDayRecord,
  CalendarEvent,
  Document,
  DocumentTag,
} from "../types";
import type { ApiCalendarEvent } from "./api";
import { formatDateKey } from "./calendar";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function localParts(iso: string): {
  dateKey: string;
  time: string;
} {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { dateKey: iso.slice(0, 10), time: "00:00" };
  }
  return {
    dateKey: formatDateKey(date),
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

/** Build ISO timestamptz from local dateKey + HH:mm. */
export function toEventIso(dateKey: string, time: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date(y, m - 1, d, hours || 0, minutes || 0, 0, 0);
  return date.toISOString();
}

export function mapApiCalendarEvent(event: ApiCalendarEvent): CalendarEvent {
  const start = localParts(event.starts_at);
  const end = localParts(event.ends_at);
  return {
    id: String(event.id),
    title: event.title,
    dateKey: start.dateKey,
    time: start.time,
    endTime: end.time,
    status: event.status,
    scope: event.scope,
    ...(event.description ? { description: event.description } : {}),
  };
}

export function calendarEventToCreateBody(
  event: Pick<
    CalendarEvent,
    "title" | "dateKey" | "time" | "endTime" | "status" | "description" | "scope"
  >,
  scope: "personal" | "company",
): {
  scope: "personal" | "company";
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
} {
  const endTime = event.endTime ?? event.time;
  return {
    scope: event.scope ?? scope,
    title: event.title,
    description: event.description?.trim() ? event.description : null,
    starts_at: toEventIso(event.dateKey, event.time),
    ends_at: toEventIso(event.dateKey, endTime),
    status: event.status || "Запланировано",
  };
}

function dayRecordKind(doc: Document): CalendarDayRecord["kind"] {
  if (doc.tag === "Протокол" || doc.hasReport) return "protocol";
  if ((doc.assetCount ?? 0) > 0) return "file";
  if (doc.tag === "Отчёт" || doc.tag === "Документация") return "file";
  return "note";
}

function documentDateKey(doc: Document): string {
  if (doc.createdAt) return localParts(doc.createdAt).dateKey;
  const parsed = Date.parse(doc.dateLabel);
  if (!Number.isNaN(parsed)) return formatDateKey(new Date(parsed));
  return formatDateKey(new Date());
}

/** Map archive documents onto calendar day records by created_at. */
export function mapDocumentsToDayRecords(
  documents: Document[],
): CalendarDayRecord[] {
  return documents.map((doc) => ({
    id: `rec-${doc.id}`,
    documentId: doc.id,
    title: doc.title,
    dateKey: documentDateKey(doc),
    kind: dayRecordKind(doc),
    tag: doc.tag as DocumentTag | undefined,
    areaId: doc.areaId,
  }));
}

export function dayRecordsForDateKey(
  records: CalendarDayRecord[],
  dateKey: string,
): CalendarDayRecord[] {
  return records
    .filter((record) => record.dateKey === dateKey)
    .sort((a, b) => a.title.localeCompare(b.title, "ru"));
}

/** Default wide date window for calendar fetch (±1 year). */
export function defaultCalendarRange(now = new Date()): {
  from: string;
  to: string;
} {
  const from = new Date(now.getFullYear() - 1, 0, 1);
  const to = new Date(now.getFullYear() + 1, 11, 31, 23, 59, 59);
  return { from: from.toISOString(), to: to.toISOString() };
}
