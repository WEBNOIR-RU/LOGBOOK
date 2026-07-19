import { useMemo, useState } from "react";
import type { CalendarEvent, Document, DocumentTag } from "../../types";
import { DocumentCard } from "../areas/DocumentCard";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

interface CalendarWidgetProps {
  events: CalendarEvent[];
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

  // Добиваем только текущую неделю, без лишней недели следующего месяца
  const remaining = (7 - (cells.length % 7)) % 7;
  for (let day = 1; day <= remaining; day++) {
    cells.push({
      day,
      isCurrentMonth: false,
      date: new Date(year, month + 1, day),
    });
  }

  return cells;
}

export function CalendarWidget({ events }: CalendarWidgetProps) {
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

  const eventDates = useMemo(
    () => new Set(events.map((event) => event.date)),
    [events],
  );

  const selectedDayEvents = useMemo(
    () =>
      selectedDate.getMonth() === month && selectedDate.getFullYear() === year
        ? events.filter((event) => event.date === selectedDate.getDate())
        : [],
    [events, month, selectedDate, year],
  );

  const previewEvent = selectedDayEvents[0] ?? null;
  const hasMultipleEvents = selectedDayEvents.length > 1;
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
      <div className="flex shrink-0 flex-col space-y-5 rounded-xl border border-border-muted bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="leading-none">
            <p className="translate-y-[1px] text-[56px] font-bold tracking-tight text-on-surface">
              {selectedDate.getDate()}
            </p>
            <p className="mt-1 text-[22px] font-bold uppercase tracking-wide text-on-surface">
              {MONTHS_GENITIVE[selectedDate.getMonth()]}
            </p>
          </div>
          <p className="pt-2 text-[15px] font-medium text-on-surface/40">
            {MONTHS_NOMINATIVE[month]}
          </p>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={goToPrevMonth}
            className="absolute -left-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-accent-blue transition-colors hover:bg-accent-blue/10"
            aria-label="Предыдущий месяц"
          >
            <Icon name="chevron_left" className="text-[22px]" />
          </button>
          <button
            type="button"
            onClick={goToNextMonth}
            className="absolute -right-1 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-accent-blue transition-colors hover:bg-accent-blue/10"
            aria-label="Следующий месяц"
          >
            <Icon name="chevron_right" className="text-[22px]" />
          </button>

          <div className="grid grid-cols-7 gap-y-3 px-7 text-center">
            {WEEKDAYS.map((day) => (
              <span
                key={day.id}
                className="pb-1 text-[13px] font-bold text-on-surface"
              >
                {day.label}
              </span>
            ))}

            {cells.map((cell, idx) => {
              const isSelected = isSameDay(cell.date, selectedDate);
              const isToday = isSameDay(cell.date, today);
              const hasEvent = cell.isCurrentMonth && eventDates.has(cell.day);
              const showRing = hasEvent || (isToday && !isSelected);

              return (
                <button
                  key={`${cell.date.getFullYear()}-${cell.date.getMonth()}-${cell.day}-${idx}`}
                  type="button"
                  onClick={() => selectDay(cell)}
                  className={[
                    "mx-auto flex h-10 w-10 items-center justify-center rounded-full text-[14px] font-medium leading-none transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/40",
                    cell.isCurrentMonth
                      ? "text-on-surface"
                      : "text-on-surface/25",
                    isSelected
                      ? "bg-accent-blue font-bold text-white"
                      : isToday
                        ? "bg-[#ebe3d5] text-on-surface"
                        : "hover:bg-black/5",
                  ].join(" ")}
                  style={
                    showRing && !isSelected
                      ? {
                          boxShadow:
                            "inset 0 0 0 1.5px var(--color-accent-blue)",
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

        <div className="flex h-[84px] flex-col justify-between border-t border-border-muted pt-4">
          {previewEvent ? (
            <>
              <div className="flex min-h-0 items-start gap-2.5">
                <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-blue" />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold leading-snug">
                    {previewEvent.title}
                  </p>
                  <p className="truncate text-[11px] text-on-surface/50">
                    {previewEvent.time} • {previewEvent.status}
                  </p>
                </div>
              </div>
              <div className="flex h-6 items-center">
                {hasMultipleEvents ? (
                  <button
                    type="button"
                    onClick={() => setIsEventsModalOpen(true)}
                    className="text-[12px] font-medium text-accent-blue transition-colors hover:text-accent-blue/80"
                  >
                    Смотреть все ({selectedDayEvents.length})
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <p className="text-[12px] text-on-surface/40">
                Нет событий на этот день
              </p>
              <div className="h-6" aria-hidden="true" />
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
              {selectedDayEvents.length}{" "}
              {selectedDayEvents.length === 1
                ? "запись"
                : selectedDayEvents.length < 5
                  ? "записи"
                  : "записей"}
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

        <div className="grid max-h-[60vh] grid-cols-[repeat(auto-fill,minmax(116px,140px))] content-start gap-3 overflow-y-auto pr-1 min-[1920px]:grid-cols-[repeat(auto-fill,minmax(140px,168px))] min-[1920px]:gap-4">
          {modalDocuments.map((document) => (
            <DocumentCard key={document.id} document={document} />
          ))}
        </div>
      </Modal>
    </>
  );
}
