import type { CalendarEvent } from "../types";

const WEEKDAY_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"] as const;

const MONTHS_NOMINATIVE = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
] as const;

const MONTHS_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
] as const;

export const CALENDAR_HOUR_START = 0;
export const CALENDAR_HOUR_END = 24;
export const CALENDAR_SLOT_PX = 56;

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function startOfWeek(date: Date): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  result.setDate(result.getDate() + diff);
  return result;
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + days);
  return result;
}

export function buildWeekDays(anchor: Date): Date[] {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1;
}

export function buildMonthCells(
  year: number,
  month: number,
): { date: Date; inMonth: boolean }[] {
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const prevMonthDays = getDaysInMonth(year, month - 1);
  const cells: { date: Date; inMonth: boolean }[] = [];

  for (let i = firstDay - 1; i >= 0; i -= 1) {
    const day = prevMonthDays - i;
    cells.push({
      date: new Date(year, month - 1, day),
      inMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      date: new Date(year, month, day),
      inMonth: true,
    });
  }

  const trailing = 42 - cells.length;
  for (let day = 1; day <= trailing; day += 1) {
    cells.push({
      date: new Date(year, month + 1, day),
      inMonth: false,
    });
  }

  return cells;
}

export function weekdayShort(date: Date): string {
  const day = date.getDay();
  const index = day === 0 ? 6 : day - 1;
  return WEEKDAY_SHORT[index];
}

export function monthNominative(month: number): string {
  return MONTHS_NOMINATIVE[month];
}

export function formatDayHeading(date: Date): string {
  return `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}`;
}

export function formatWeekRange(days: Date[]): string {
  if (days.length === 0) return "";
  const first = days[0];
  const last = days[days.length - 1];
  if (first.getMonth() === last.getMonth()) {
    return `${first.getDate()}–${last.getDate()} ${MONTHS_GENITIVE[first.getMonth()]} ${first.getFullYear()}`;
  }
  return `${first.getDate()} ${MONTHS_GENITIVE[first.getMonth()]} – ${last.getDate()} ${MONTHS_GENITIVE[last.getMonth()]} ${last.getFullYear()}`;
}

export function parseTimeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + (minutes || 0);
}

export function minutesToTime(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function defaultEndTime(start: string): string {
  return minutesToTime(Math.min(parseTimeToMinutes(start) + 60, 23 * 60 + 59));
}

/**
 * Пересекается ли событие с часовым слотом (например `15:00` = 15:00–16:00).
 */
export function eventOverlapsHourSlot(
  event: CalendarEvent,
  dateKey: string,
  hourTime: string,
): boolean {
  if (event.dateKey !== dateKey) return false;
  const slotStart = parseTimeToMinutes(hourTime);
  const slotEnd = slotStart + 60;
  const start = parseTimeToMinutes(event.time);
  const end = parseTimeToMinutes(event.endTime ?? defaultEndTime(event.time));
  return start < slotEnd && end > slotStart;
}

/** Событие в этом слоте (предпочтительно с тем же временем начала). */
export function findEventInHourSlot(
  events: CalendarEvent[],
  dateKey: string,
  hourTime: string,
): CalendarEvent | null {
  const dayEvents = events.filter((event) =>
    eventOverlapsHourSlot(event, dateKey, hourTime),
  );
  if (dayEvents.length === 0) return null;
  return (
    dayEvents.find((event) => event.time === hourTime) ?? dayEvents[0] ?? null
  );
}

/** Позиция блока события в недельной сетке (часы CALENDAR_HOUR_START..END). */
export function eventBlockStyle(
  event: CalendarEvent,
): { top: number; height: number } | null {
  const startMin = parseTimeToMinutes(event.time);
  const endMin = parseTimeToMinutes(
    event.endTime ?? defaultEndTime(event.time),
  );
  const gridStart = CALENDAR_HOUR_START * 60;
  const gridEnd = CALENDAR_HOUR_END * 60;
  const clampedStart = Math.max(startMin, gridStart);
  const clampedEnd = Math.min(Math.max(endMin, clampedStart + 30), gridEnd);
  if (clampedStart >= gridEnd || clampedEnd <= gridStart) return null;

  const top =
    ((clampedStart - gridStart) / 60) * CALENDAR_SLOT_PX;
  const height = Math.max(
    ((clampedEnd - clampedStart) / 60) * CALENDAR_SLOT_PX,
    24,
  );
  return { top, height };
}

export function eventAccentClass(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized.includes("актив")) {
    return "bg-accent-blue/15 text-accent-blue border-accent-blue/25";
  }
  if (normalized.includes("заверш")) {
    return "bg-surface-container text-on-surface/55 border-border-muted";
  }
  return "bg-accent-emerald/15 text-accent-emerald border-accent-emerald/25";
}

export function eventSolidClass(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized.includes("актив")) return "bg-accent-blue text-white";
  if (normalized.includes("заверш")) return "bg-secondary text-white";
  return "bg-accent-emerald text-white";
}

export function createCalendarEventId(): string {
  return `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function eventsForDateKey(
  events: CalendarEvent[],
  dateKey: string,
): CalendarEvent[] {
  return events
    .filter((event) => event.dateKey === dateKey)
    .sort(
      (a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time),
    );
}

export function dayOfMonthFromKey(dateKey: string): number {
  return parseDateKey(dateKey).getDate();
}
