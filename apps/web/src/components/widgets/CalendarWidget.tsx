import { useMemo, useState } from "react";
import {
  formatDateKey,
  eventsForDateKey,
} from "../../lib/calendar";
import { dayRecordsForDateKey } from "../../lib/mapCalendar";
import type {
  CalendarDayRecord,
  CalendarEvent,
  Document,
  DocumentTag,
} from "../../types";
import { DocumentCard } from "../areas/DocumentCard";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface CalendarWidgetProps {
  events: CalendarEvent[];
  dayRecords?: CalendarDayRecord[];
  /** company — корпоративный календарь (другой акцент и подписи) */
  variant?: "personal" | "company";
  onOpenDayRecord?: (record: CalendarDayRecord) => void;
}

const WEEKDAYS = [
  { id: "mon", label: "Пн" },
  { id: "tue", label: "Вт" },
  { id: "wed", label: "Ср" },
  { id: "thu", label: "Чт" },
  { id: "fri", label: "Пт" },
  { id: "sat", label: "Сб" },
  { id: "sun", label: "Вс" },
] as const;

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
  "ЯНВАРЯ",
  "ФЕВРАЛЯ",
  "МАРТА",
  "АПРЕЛЯ",
  "МАЯ",
  "ИЮНЯ",
  "ИЮЛЯ",
  "АВГУСТА",
  "СЕНТЯБРЯ",
  "ОКТЯБРЯ",
  "НОЯБРЯ",
  "ДЕКАБРЯ",
] as const;

const MONTHS_SHORT = [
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
] as const;

interface CalendarCell {
  day: number;
  isCurrentMonth: boolean;
  date: Date;
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number) {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1;
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function padDay(day: number) {
  return String(day).padStart(2, "0");
}

function formatDateLabel(date: Date) {
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

function eventToDocument(event: CalendarEvent, selectedDate: Date): Document {
  return {
    id: event.id,
    dateLabel: formatDateLabel(selectedDate),
    title: event.title,
    tag: event.status as DocumentTag,
  };
}

function buildMonthCells(year: number, month: number): CalendarCell[] {
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const prevMonthDays = getDaysInMonth(year, month - 1);
  const cells: CalendarCell[] = [];

  for (let i = firstDay - 1; i >= 0; i--) {
    const day = prevMonthDays - i;
    cells.push({
      day,
      isCurrentMonth: false,
      date: new Date(year, month - 1, day),
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      day,
      isCurrentMonth: true,
      date: new Date(year, month, day),
    });
  }

  // Всегда 6 недель (42 ячейки), чтобы высота виджета не прыгала между месяцами
  const trailing = 42 - cells.length;
  for (let day = 1; day <= trailing; day++) {
    cells.push({
      day,
      isCurrentMonth: false,
      date: new Date(year, month + 1, day),
    });
  }

  return cells;
}

export function CalendarWidget({
  events,
  dayRecords = [],
  variant = "personal",
  onOpenDayRecord,
}: CalendarWidgetProps) {
  const isCompany = variant === "company";
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [viewDate, setViewDate] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState(() => today);
  const [isEventsModalOpen, setIsEventsModalOpen] = useState(false);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const cells = useMemo(() => buildMonthCells(year, month), [year, month]);

  const markedDates = useMemo(() => {
    const keys = new Set(events.map((event) => event.dateKey));
    for (const record of dayRecords) keys.add(record.dateKey);
    return keys;
  }, [events, dayRecords]);

  const selectedKey = formatDateKey(selectedDate);
  const selectedDayEvents = useMemo(
    () => eventsForDateKey(events, selectedKey),
    [events, selectedKey],
  );
  const selectedDayRecords = useMemo(
    () => dayRecordsForDateKey(dayRecords, selectedKey),
    [dayRecords, selectedKey],
  );

  const previewEvent = selectedDayEvents[0] ?? null;
  const previewRecord =
    previewEvent == null ? (selectedDayRecords[0] ?? null) : null;
  const dayItemCount = selectedDayEvents.length + selectedDayRecords.length;
  const hasMultipleItems = dayItemCount > 1;
  const modalDocuments = useMemo(
    () => selectedDayEvents.map((event) => eventToDocument(event, selectedDate)),
    [selectedDate, selectedDayEvents],
  );

  const goToPrevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };

  const goToNextMonth = () => {
    setViewDate(new Date(year, month + 1, 1));
  };

  const selectDay = (cell: CalendarCell) => {
    setSelectedDate(cell.date);
    setIsEventsModalOpen(false);
    if (!cell.isCurrentMonth) {
      setViewDate(new Date(cell.date.getFullYear(), cell.date.getMonth(), 1));
    }
  };

  return (
    <>
      <div
        className={[
          "flex shrink-0 flex-col space-y-3 p-3.5 shadow-sm min-[1800px]:space-y-4 min-[1800px]:p-4",
          isCompany
            ? "rounded-lg border border-blue-100/70 bg-gradient-to-b from-blue-50/50 via-sky-50/20 to-white"
            : "rounded-xl border border-border-muted bg-white",
        ].join(" ")}
      >
        <div className="flex items-end justify-between gap-2">
          <div className="leading-none">
            {isCompany ? (
              <p className="mb-1 text-[8px] font-bold uppercase tracking-[0.16em] text-on-surface-variant opacity-50">
                Календарь компании
              </p>
            ) : null}
            <p
              className={[
                "font-bold tracking-tight text-on-surface",
                isCompany
                  ? "text-[28px] min-[1800px]:text-[36px]"
                  : "text-[32px] min-[1800px]:text-[40px]",
              ].join(" ")}
            >
              {selectedDate.getDate()}
            </p>
            <p className="mt-0.5 text-[12px] font-bold uppercase tracking-wide text-on-surface/70 min-[1800px]:text-[14px]">
              {MONTHS_GENITIVE[selectedDate.getMonth()]}
            </p>
          </div>
          <p className="pb-0.5 text-[12px] font-medium text-on-surface/40 min-[1800px]:text-[13px]">
            {MONTHS_NOMINATIVE[month]}
          </p>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={goToPrevMonth}
            className="absolute -left-0.5 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-accent-blue transition-colors hover:bg-accent-blue/10 min-[1800px]:h-8 min-[1800px]:w-8"
            aria-label="Предыдущий месяц"
          >
            <Icon name="chevron_left" className="text-[16px] min-[1800px]:text-[18px]" />
          </button>
          <button
            type="button"
            onClick={goToNextMonth}
            className="absolute -right-0.5 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-accent-blue transition-colors hover:bg-accent-blue/10 min-[1800px]:h-8 min-[1800px]:w-8"
            aria-label="Следующий месяц"
          >
            <Icon name="chevron_right" className="text-[16px] min-[1800px]:text-[18px]" />
          </button>

          <div className="grid grid-cols-7 gap-y-1.5 px-5 text-center min-[1800px]:gap-y-2.5 min-[1800px]:px-6">
            {WEEKDAYS.map((day) => (
              <span
                key={day.id}
                className={[
                  "pb-0.5 text-[10px] font-bold min-[1800px]:text-[11px]",
                  isCompany ? "text-on-surface/55" : "text-on-surface/55",
                ].join(" ")}
              >
                {day.label}
              </span>
            ))}

            {cells.map((cell, idx) => {
              const isSelected = isSameDay(cell.date, selectedDate);
              const isToday = isSameDay(cell.date, today);
              const hasEvent =
                cell.isCurrentMonth && markedDates.has(formatDateKey(cell.date));
              const showRing = hasEvent || (isToday && !isSelected);
              const selectedBg = "bg-accent-blue";
              const ringColor = "inset 0 0 0 1.5px var(--color-accent-blue)";

              return (
                <button
                  key={`${cell.date.getFullYear()}-${cell.date.getMonth()}-${cell.day}-${idx}`}
                  type="button"
                  onClick={() => selectDay(cell)}
                  className={[
                    "mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-medium leading-none transition-colors min-[1800px]:h-10 min-[1800px]:w-10 min-[1800px]:text-[13px]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/40",
                    cell.isCurrentMonth
                      ? "text-on-surface"
                      : "text-on-surface/25",
                    isSelected
                      ? [
                          selectedBg,
                          "font-bold text-white",
                          isCompany ? "shadow-sm shadow-accent-blue/25" : "",
                        ].join(" ")
                      : isToday
                        ? isCompany
                          ? "bg-blue-50 text-on-surface"
                          : "bg-[#ebe3d5] text-on-surface"
                        : isCompany
                          ? "hover:bg-blue-50/70"
                          : "hover:bg-black/5",
                  ].join(" ")}
                  style={
                    showRing && !isSelected
                      ? {
                          boxShadow: ringColor,
                        }
                      : undefined
                  }
                  aria-label={`${cell.day} ${MONTHS_NOMINATIVE[cell.date.getMonth()]}`}
                  aria-pressed={isSelected}
                >
                  <span className="translate-y-[0.5px]">{padDay(cell.day)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={[
            "flex min-h-[56px] flex-col justify-between border-t pt-2.5 min-[1800px]:min-h-[64px] min-[1800px]:pt-3",
            isCompany ? "border-blue-50" : "border-border-muted",
          ].join(" ")}
        >
          {previewEvent || previewRecord ? (
            <>
              {previewRecord && !previewEvent ? (
                <button
                  type="button"
                  onClick={() => onOpenDayRecord?.(previewRecord)}
                  className="-mx-1 flex min-h-0 w-[calc(100%+0.5rem)] items-start gap-2 rounded-lg px-1 py-0.5 text-left transition-colors hover:bg-accent-blue/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/40"
                >
                  <div
                    className={[
                      "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                      previewRecord.kind === "protocol"
                        ? "bg-accent-blue"
                        : "bg-accent-emerald",
                    ].join(" ")}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-bold leading-snug min-[1800px]:text-[12px]">
                      {previewRecord.title}
                    </p>
                    <p className="truncate text-[10px] text-on-surface/50">
                      {previewRecord.tag ?? "Запись"}
                    </p>
                  </div>
                </button>
              ) : (
                <div className="flex min-h-0 items-start gap-2">
                  <div className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-blue" />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-bold leading-snug min-[1800px]:text-[12px]">
                      {previewEvent?.title}
                    </p>
                    <p className="truncate text-[10px] text-on-surface/50">
                      {previewEvent
                        ? `${previewEvent.time} • ${previewEvent.status}`
                        : null}
                    </p>
                  </div>
                </div>
              )}
              <div className="flex h-5 items-center">
                {hasMultipleItems ? (
                  <button
                    type="button"
                    onClick={() => setIsEventsModalOpen(true)}
                    className="text-[11px] font-medium text-accent-blue transition-colors hover:text-accent-blue/80"
                  >
                    Смотреть все ({dayItemCount})
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <p className="text-[11px] text-on-surface/40">
                Нет событий на этот день
              </p>
              <div className="h-5" aria-hidden="true" />
            </>
          )}
        </div>
      </div>

      <Modal
        open={isEventsModalOpen}
        onClose={() => setIsEventsModalOpen(false)}
        panelClassName="max-w-lg"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-800">
              События за {formatDateLabel(selectedDate)}
            </h3>
            <p className="mt-0.5 text-sm text-gray-500">
              {dayItemCount}{" "}
              {dayItemCount === 1
                ? "пункт"
                : dayItemCount < 5
                  ? "пункта"
                  : "пунктов"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsEventsModalOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            aria-label="Закрыть"
          >
            <Icon name="close" className="text-[16px]" />
          </button>
        </div>

        <div className="space-y-3">
          {modalDocuments.length > 0 ? (
            <div className="grid max-h-[40vh] grid-cols-[repeat(auto-fill,minmax(116px,140px))] content-start gap-3 overflow-y-auto pr-1 min-[1920px]:grid-cols-[repeat(auto-fill,minmax(140px,168px))] min-[1920px]:gap-4">
              {modalDocuments.map((document) => (
                <DocumentCard key={document.id} document={document} />
              ))}
            </div>
          ) : null}
          {selectedDayRecords.length > 0 ? (
            <div className="space-y-1.5 border-t border-border-muted pt-3">
              <p className="text-[11px] font-bold text-on-surface/50">
                Записи
              </p>
              {selectedDayRecords.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => {
                    onOpenDayRecord?.(record);
                    setIsEventsModalOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg border border-border-muted px-2.5 py-2 text-left text-[12px] font-bold transition-colors hover:border-accent-blue/30 hover:bg-accent-blue/[0.04]"
                >
                  <span
                    className={[
                      "h-1.5 w-1.5 shrink-0 rounded-full",
                      record.kind === "protocol"
                        ? "bg-accent-blue"
                        : "bg-accent-emerald",
                    ].join(" ")}
                  />
                  <span className="truncate">{record.title}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
