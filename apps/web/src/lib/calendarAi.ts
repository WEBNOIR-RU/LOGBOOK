import type { CalendarEvent } from "../types";
import {
  createCalendarEventId,
  defaultEndTime,
  eventsForDateKey,
  formatDateKey,
  formatDayHeading,
  parseDateKey,
} from "./calendar";

export interface CalendarAiResult {
  reply: string;
  created?: CalendarEvent;
  deletedIds?: string[];
}

const WEEKDAY_NAMES = [
  "воскресенье",
  "понедельник",
  "вторник",
  "среда",
  "четверг",
  "пятница",
  "суббота",
] as const;

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function addDays(date: Date, days: number) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function resolveRelativeDate(text: string, now = new Date()): Date | null {
  const lower = text.toLowerCase();

  if (/\bсегодня\b/.test(lower)) return now;
  if (/\bзавтра\b/.test(lower)) return addDays(now, 1);
  if (/\bпослезавтра\b/.test(lower)) return addDays(now, 2);

  for (let i = 0; i < WEEKDAY_NAMES.length; i++) {
    const name = WEEKDAY_NAMES[i];
    if (!lower.includes(name)) continue;
    const current = now.getDay();
    let delta = i - current;
    if (delta <= 0) delta += 7;
    return addDays(now, delta);
  }

  const dotted = lower.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
  if (dotted) {
    const day = Number(dotted[1]);
    const month = Number(dotted[2]) - 1;
    const year = dotted[3]
      ? Number(dotted[3].length === 2 ? `20${dotted[3]}` : dotted[3])
      : now.getFullYear();
    return new Date(year, month, day);
  }

  const monthMatch = lower.match(
    /\b(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\b/,
  );
  if (monthMatch) {
    const months = [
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
    ];
    const day = Number(monthMatch[1]);
    const month = months.indexOf(monthMatch[2]);
    return new Date(now.getFullYear(), month, day);
  }

  return null;
}

function extractTime(text: string): string | null {
  const match = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  if (match) return `${pad(Number(match[1]))}:${match[2]}`;

  const hourOnly = text.match(/\bв\s+([01]?\d|2[0-3])\b/);
  if (hourOnly) return `${pad(Number(hourOnly[1]))}:00`;

  return null;
}

function extractTitle(text: string): string {
  let cleaned = text
    .replace(
      /\b(создай|создать|добавь|добавить|назначь|запланируй|событие|встречу|митинг|созвон)\b/gi,
      " ",
    )
    .replace(/\b(сегодня|завтра|послезавтра)\b/gi, " ")
    .replace(
      /\b(понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)\b/gi,
      " ",
    )
    .replace(
      /\b\d{1,2}\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\b/gi,
      " ",
    )
    .replace(/\b\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?\b/g, " ")
    .replace(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/g, " ")
    .replace(/\bв\s+([01]?\d|2[0-3])\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  cleaned = cleaned.replace(/^[\s,.:;—-]+|[\s,.:;—-]+$/g, "");
  if (!cleaned) return "Новое событие";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function listEventsReply(events: CalendarEvent[], date: Date): string {
  const key = formatDateKey(date);
  const dayEvents = eventsForDateKey(events, key);
  if (dayEvents.length === 0) {
    return `На ${formatDayHeading(date)} событий пока нет. Могу создать — напишите, например: «добавь завтра в 15:00 Sync».`;
  }
  const lines = dayEvents.map(
    (event) =>
      `• ${event.time}${event.endTime ? `–${event.endTime}` : ""} — ${event.title}`,
  );
  return `На ${formatDayHeading(date)}:\n${lines.join("\n")}`;
}

/** Локальный ассистент календаря: понимает создание/просмотр/удаление событий. */
export function processCalendarAiMessage(
  message: string,
  events: CalendarEvent[],
  now = new Date(),
): CalendarAiResult {
  const text = message.trim();
  if (!text) {
    return {
      reply: "Напишите, что нужно сделать с календарём.",
    };
  }

  const lower = text.toLowerCase();

  if (
    /(что|какие|покажи|список).*(сегодня|завтра)|сегодня\??$|завтра\??$/.test(
      lower,
    ) ||
    /^(что у меня|расписание)/.test(lower)
  ) {
    const date =
      resolveRelativeDate(lower, now) ??
      (/\bзавтра\b/.test(lower) ? addDays(now, 1) : now);
    return { reply: listEventsReply(events, date) };
  }

  if (/(удали|удалить|убери|отмени)/.test(lower)) {
    const titleHint = extractTitle(text)
      .replace(/^(Удали|Удалить|Убери|Отмени)\s*/i, "")
      .trim()
      .toLowerCase();
    const matches = events.filter((event) =>
      event.title.toLowerCase().includes(titleHint || "__none__"),
    );
    if (!titleHint || matches.length === 0) {
      return {
        reply:
          "Не нашёл событие для удаления. Уточните название, например: «удали Sprint Review».",
      };
    }
    const target = matches[0];
    return {
      reply: `Удалил «${target.title}» (${formatDayHeading(parseDateKey(target.dateKey))}, ${target.time}).`,
      deletedIds: [target.id],
    };
  }

  if (
    /(создай|создать|добавь|добавить|назначь|запланируй|встречу|событие|митинг|созвон)/.test(
      lower,
    )
  ) {
    const date = resolveRelativeDate(lower, now) ?? now;
    const time = extractTime(lower) ?? "10:00";
    const title = extractTitle(text);
    const endTime = defaultEndTime(time);
    const created: CalendarEvent = {
      id: createCalendarEventId(),
      title,
      dateKey: formatDateKey(date),
      time,
      endTime,
      status: "Запланировано",
      description: "Создано через ИИ-ассистента",
    };

    return {
      reply: `Готово: «${created.title}» на ${formatDayHeading(date)} в ${created.time}–${created.endTime}.`,
      created,
    };
  }

  if (/(помо|что уме|как)/.test(lower)) {
    return {
      reply:
        "Могу создавать события, показывать день и удалять по названию.\nПримеры:\n• добавь завтра в 15:00 Sync с командой\n• что у меня сегодня\n• удали Demo день",
    };
  }

  // Fallback: if message looks like a title + time, still try to create
  const maybeTime = extractTime(lower);
  if (maybeTime && text.length > 3) {
    const date = resolveRelativeDate(lower, now) ?? now;
    const title = extractTitle(text);
    const created: CalendarEvent = {
      id: createCalendarEventId(),
      title,
      dateKey: formatDateKey(date),
      time: maybeTime,
      endTime: defaultEndTime(maybeTime),
      status: "Запланировано",
      description: "Создано через ИИ-ассистента",
    };
    return {
      reply: `Добавил «${created.title}» на ${formatDayHeading(date)} в ${created.time}.`,
      created,
    };
  }

  return {
    reply:
      "Понял запрос, но не уверен в действии. Попробуйте: «добавь завтра в 14:00 Созвон» или «что у меня сегодня».",
  };
}
