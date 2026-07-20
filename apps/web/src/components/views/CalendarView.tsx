import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CALENDAR_HOUR_END,
  CALENDAR_HOUR_START,
  CALENDAR_SLOT_PX,
  addDays,
  buildWeekDays,
  eventAccentClass,
  eventBlockStyle,
  eventSolidClass,
  eventsForDateKey,
  formatDateKey,
  formatWeekRange,
  isSameDay,
  monthNominative,
  startOfWeek,
  weekdayShort,
} from "../../lib/calendar";
import type { CalendarEvent } from "../../types";
import { Icon } from "../ui/Icon";
import {
  EventModal,
  buildEventFromPayload,
  type EventFormPayload,
} from "../calendar/EventModal";

type CalendarMode = "week" | "month";

interface CalendarViewProps {
  events: CalendarEvent[];
  onCreateEvent: (event: CalendarEvent) => void;
  onUpdateEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (eventId: string) => void;
}

interface DraftSlot {
  dateKey: string;
  time: string;
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number) {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1;
}

function buildMonthCells(year: number, month: number) {
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const prevMonthDays = getDaysInMonth(year, month - 1);
  const cells: { date: Date; inMonth: boolean }[] = [];

  for (let i = firstDay - 1; i >= 0; i--) {
    const day = prevMonthDays - i;
    cells.push({
      date: new Date(year, month - 1, day),
      inMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      date: new Date(year, month, day),
      inMonth: true,
    });
  }

  const trailing = 42 - cells.length;
  for (let day = 1; day <= trailing; day++) {
    cells.push({
      date: new Date(year, month + 1, day),
      inMonth: false,
    });
  }

  return cells;
}

const HOURS = Array.from(
  { length: CALENDAR_HOUR_END - CALENDAR_HOUR_START },
  (_, index) => CALENDAR_HOUR_START + index,
);

export function CalendarView({
  events,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: CalendarViewProps) {
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [mode, setMode] = useState<CalendarMode>("week");
  const [anchorDate, setAnchorDate] = useState(() => today);
  const [selectedDate, setSelectedDate] = useState(() => today);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [draftSlot, setDraftSlot] = useState<DraftSlot | null>(null);

  const weekDays = useMemo(() => buildWeekDays(anchorDate), [anchorDate]);
  const monthYear = anchorDate.getFullYear();
  const monthIndex = anchorDate.getMonth();
  const monthCells = useMemo(
    () => buildMonthCells(monthYear, monthIndex),
    [monthYear, monthIndex],
  );

  const selectedEvents = useMemo(
    () => eventsForDateKey(events, formatDateKey(selectedDate)),
    [events, selectedDate],
  );

  const heading =
    mode === "week"
      ? formatWeekRange(weekDays)
      : `${monthNominative(monthIndex)} ${monthYear}`;

  const openCreate = (dateKey?: string, time?: string) => {
    setEditingEvent(null);
    setDraftSlot({
      dateKey: dateKey ?? formatDateKey(selectedDate),
      time: time ?? "10:00",
    });
    setModalOpen(true);
  };

  const openEdit = (event: CalendarEvent) => {
    setDraftSlot(null);
    setEditingEvent(event);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingEvent(null);
    setDraftSlot(null);
  };

  const handleSave = (payload: EventFormPayload, eventId?: string) => {
    if (eventId) {
      onUpdateEvent(buildEventFromPayload(payload, eventId));
    } else {
      onCreateEvent(buildEventFromPayload(payload));
    }
    setSelectedDate(
      new Date(
        Number(payload.dateKey.slice(0, 4)),
        Number(payload.dateKey.slice(5, 7)) - 1,
        Number(payload.dateKey.slice(8, 10)),
      ),
    );
    closeModal();
  };

  const handleDelete = (eventId: string) => {
    onDeleteEvent(eventId);
    closeModal();
  };

  const goPrev = () => {
    if (mode === "week") {
      setAnchorDate((current) => addDays(startOfWeek(current), -7));
      return;
    }
    setAnchorDate(new Date(monthYear, monthIndex - 1, 1));
  };

  const goNext = () => {
    if (mode === "week") {
      setAnchorDate((current) => addDays(startOfWeek(current), 7));
      return;
    }
    setAnchorDate(new Date(monthYear, monthIndex + 1, 1));
  };

  const goToday = () => {
    setAnchorDate(today);
    setSelectedDate(today);
  };

  return (
    <div className="relative flex h-full min-h-0 w-[72%] flex-col overflow-hidden pt-[5px] pr-[5px] pb-4 pl-4 min-[1800px]:w-[68%]">
      <div className="flex flex-wrap items-center gap-1.5 min-[1920px]:gap-2">
        <div className="mr-auto flex items-center gap-1.5 min-[1920px]:gap-2">
          <button
            type="button"
            onClick={goToday}
            className="h-8 rounded-full border border-border-muted bg-white px-3 text-[11px] font-bold transition-colors hover:bg-surface-container min-[1920px]:h-9"
          >
            Сегодня
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={goPrev}
              className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface transition-colors hover:bg-black/5 min-[1920px]:h-9 min-[1920px]:w-9"
              aria-label="Назад"
            >
              <Icon name="chevron_left" className="text-[16px]" />
            </button>
            <button
              type="button"
              onClick={goNext}
              className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface transition-colors hover:bg-black/5 min-[1920px]:h-9 min-[1920px]:w-9"
              aria-label="Вперёд"
            >
              <Icon name="chevron_right" className="text-[16px]" />
            </button>
          </div>
          <h2 className="text-[15px] font-bold text-on-surface min-[1920px]:text-[17px]">
            {heading}
          </h2>
        </div>

        <div className="flex items-center rounded-full border border-border-muted bg-white p-0.5">
          {(
            [
              ["week", "Неделя"],
              ["month", "Месяц"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={[
                "h-7 rounded-full px-3 text-[11px] font-bold transition-colors min-[1920px]:h-8",
                mode === value
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:bg-surface-container",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => openCreate()}
          className="flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-[11px] font-bold text-on-primary transition-opacity hover:opacity-90 min-[1920px]:h-9 min-[1920px]:px-3.5"
        >
          <Icon name="add" className="text-[13px]" />
          Событие
        </button>
      </div>

      <div className="flex min-h-0 flex-1 gap-3 overflow-hidden pt-[5px]">
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-border-muted bg-white shadow-sm">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
              transition={{ duration: 0.22, ease: [0.2, 1, 0.2, 1] }}
              className="absolute inset-0"
            >
              {mode === "week" ? (
                <WeekGrid
                  days={weekDays}
                  events={events}
                  today={today}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  onCreateAt={(dateKey, time) => openCreate(dateKey, time)}
                  onEditEvent={openEdit}
                />
              ) : (
                <MonthGrid
                  cells={monthCells}
                  events={events}
                  today={today}
                  selectedDate={selectedDate}
                  onSelectDate={(date) => {
                    setSelectedDate(date);
                    setAnchorDate(
                      new Date(date.getFullYear(), date.getMonth(), 1),
                    );
                  }}
                  onCreateAt={(dateKey) => openCreate(dateKey)}
                  onEditEvent={openEdit}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <aside className="hidden w-[220px] shrink-0 flex-col overflow-hidden rounded-xl border border-border-muted bg-white shadow-sm min-[1400px]:flex">
          <div className="border-b border-border-muted px-3 py-2.5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={formatDateKey(selectedDate)}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.2, 1, 0.2, 1] }}
              >
                <p className="text-[11px] font-bold text-on-surface">
                  {selectedDate.getDate()}{" "}
                  {monthNominative(selectedDate.getMonth()).toLowerCase()}
                </p>
                <p className="text-[10px] text-on-surface-variant opacity-55">
                  {selectedEvents.length === 0
                    ? "Нет событий"
                    : `${selectedEvents.length} на этот день`}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={formatDateKey(selectedDate)}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.2, 1, 0.2, 1] }}
                className="space-y-1.5"
              >
                {selectedEvents.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => openCreate(formatDateKey(selectedDate))}
                    className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border-muted px-2 py-4 text-[11px] font-bold text-on-surface-variant transition-colors hover:border-accent-blue/40 hover:text-accent-blue"
                  >
                    <Icon name="add" className="text-[12px]" />
                    Добавить
                  </button>
                ) : (
                  selectedEvents.map((event, index) => (
                    <motion.button
                      key={event.id}
                      type="button"
                      initial={{ opacity: 0, y: 10, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        duration: 0.22,
                        delay: index * 0.045,
                        ease: [0.2, 1, 0.2, 1],
                      }}
                      onClick={() => openEdit(event)}
                      className={[
                        "flex w-full flex-col gap-0.5 rounded-lg border px-2.5 py-2 text-left transition-opacity hover:opacity-90",
                        eventAccentClass(event.status),
                      ].join(" ")}
                    >
                      <span className="truncate text-[11px] font-bold">
                        {event.title}
                      </span>
                      <span className="text-[10px] opacity-70">
                        {event.time}
                        {event.endTime ? `–${event.endTime}` : ""} ·{" "}
                        {event.status}
                      </span>
                    </motion.button>
                  ))
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </aside>
      </div>

      <EventModal
        open={modalOpen}
        mode={editingEvent ? "edit" : "create"}
        initial={editingEvent}
        defaultDateKey={draftSlot?.dateKey}
        defaultTime={draftSlot?.time}
        onClose={closeModal}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </div>
  );
}

function WeekGrid({
  days,
  events,
  today,
  selectedDate,
  onSelectDate,
  onCreateAt,
  onEditEvent,
}: {
  days: Date[];
  events: CalendarEvent[];
  today: Date;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onCreateAt: (dateKey: string, time: string) => void;
  onEditEvent: (event: CalendarEvent) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridHeight =
    (CALENDAR_HOUR_END - CALENDAR_HOUR_START) * CALENDAR_SLOT_PX;

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const focusHour = Math.min(
      Math.max(new Date().getHours() - 1, 7),
      CALENDAR_HOUR_END - 4,
    );
    node.scrollTop = focusHour * CALENDAR_SLOT_PX;
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid shrink-0 grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border-muted">
        <div />
        {days.map((day) => {
          const isToday = isSameDay(day, today);
          const isSelected = isSameDay(day, selectedDate);
          return (
            <button
              key={formatDateKey(day)}
              type="button"
              onClick={() => onSelectDate(day)}
              className={[
                "flex flex-col items-center gap-0.5 border-l border-border-muted py-2 transition-colors",
                isSelected ? "bg-accent-blue/5" : "hover:bg-black/[0.02]",
              ].join(" ")}
            >
              <span className="text-[10px] font-bold uppercase text-on-surface-variant opacity-55">
                {weekdayShort(day)}
              </span>
              <span
                className={[
                  "flex h-8 w-8 items-center justify-center rounded-full text-[14px] font-bold",
                  isToday
                    ? "bg-accent-blue text-white"
                    : isSelected
                      ? "bg-primary text-on-primary"
                      : "text-on-surface",
                ].join(" ")}
              >
                {day.getDate()}
              </span>
            </button>
          );
        })}
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div
          className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))]"
          style={{ height: gridHeight }}
        >
          <div className="relative">
            {HOURS.map((hour) => (
              <div
                key={hour}
                className={[
                  "absolute right-2 text-[10px] font-medium text-on-surface/35",
                  hour === 0 ? "top-1" : "-translate-y-1/2",
                ].join(" ")}
                style={
                  hour === 0
                    ? undefined
                    : {
                        top: (hour - CALENDAR_HOUR_START) * CALENDAR_SLOT_PX,
                      }
                }
              >
                {String(hour).padStart(2, "0")}:00
              </div>
            ))}
          </div>

          {days.map((day) => {
            const dateKey = formatDateKey(day);
            const dayEvents = eventsForDateKey(events, dateKey);
            return (
              <div
                key={dateKey}
                className="relative border-l border-border-muted"
              >
                {HOURS.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    onClick={() =>
                      onCreateAt(
                        dateKey,
                        `${String(hour).padStart(2, "0")}:00`,
                      )
                    }
                    className="absolute inset-x-0 border-t border-border-muted/70 transition-colors hover:bg-accent-blue/[0.04]"
                    style={{
                      top: (hour - CALENDAR_HOUR_START) * CALENDAR_SLOT_PX,
                      height: CALENDAR_SLOT_PX,
                    }}
                    aria-label={`Добавить событие ${dateKey} ${hour}:00`}
                  />
                ))}

                {dayEvents.map((event) => {
                  const style = eventBlockStyle(event);
                  if (!style) return null;
                  return (
                    <button
                      key={event.id}
                      type="button"
                      onClick={(clickEvent) => {
                        clickEvent.stopPropagation();
                        onSelectDate(day);
                        onEditEvent(event);
                      }}
                      className={[
                        "absolute left-1 right-1 z-10 overflow-hidden rounded-md border px-1.5 py-1 text-left shadow-sm transition-opacity hover:opacity-90",
                        eventSolidClass(event.status),
                      ].join(" ")}
                      style={{ top: style.top, height: style.height }}
                      title={event.title}
                    >
                      <p className="truncate text-[10px] font-bold leading-tight">
                        {event.title}
                      </p>
                      <p className="truncate text-[9px] opacity-80">
                        {event.time}
                        {event.endTime ? `–${event.endTime}` : ""}
                      </p>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MonthGrid({
  cells,
  events,
  today,
  selectedDate,
  onSelectDate,
  onCreateAt,
  onEditEvent,
}: {
  cells: { date: Date; inMonth: boolean }[];
  events: CalendarEvent[];
  today: Date;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onCreateAt: (dateKey: string) => void;
  onEditEvent: (event: CalendarEvent) => void;
}) {
  const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid shrink-0 grid-cols-7 border-b border-border-muted">
        {weekdays.map((label) => (
          <div
            key={label}
            className="border-l border-border-muted px-2 py-2 text-center text-[10px] font-bold uppercase text-on-surface-variant opacity-55 first:border-l-0"
          >
            {label}
          </div>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6">
        {cells.map((cell) => {
          const dateKey = formatDateKey(cell.date);
          const dayEvents = eventsForDateKey(events, dateKey);
          const isToday = isSameDay(cell.date, today);
          const isSelected = isSameDay(cell.date, selectedDate);
          const hasExtra = dayEvents.length > 2;
          const preview = dayEvents.slice(0, hasExtra ? 2 : 3);
          const extra = dayEvents.length - preview.length;

          return (
            <div
              key={dateKey}
              role="button"
              tabIndex={0}
              onClick={() => onSelectDate(cell.date)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectDate(cell.date);
                }
              }}
              className={[
                "group flex min-h-0 cursor-pointer flex-col border-b border-l border-border-muted p-1.5 first:border-l-0 transition-colors",
                isSelected
                  ? "bg-accent-blue/[0.08] ring-1 ring-inset ring-accent-blue/25"
                  : cell.inMonth
                    ? "bg-white hover:bg-black/[0.02]"
                    : "bg-surface-panel/80 hover:bg-black/[0.02]",
              ].join(" ")}
            >
              <div className="mb-1 flex shrink-0 items-center justify-between gap-1">
                <span
                  className={[
                    "flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold",
                    isToday
                      ? "bg-accent-blue text-white"
                      : isSelected
                        ? "bg-primary text-on-primary"
                        : cell.inMonth
                          ? "text-on-surface"
                          : "text-on-surface/30",
                  ].join(" ")}
                >
                  {cell.date.getDate()}
                </span>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectDate(cell.date);
                    onCreateAt(dateKey);
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-on-surface/30 opacity-0 transition-all hover:bg-accent-blue/10 hover:text-accent-blue group-hover:opacity-100"
                  aria-label="Добавить событие"
                >
                  <Icon name="add" className="text-[11px]" />
                </button>
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden">
                {preview.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      onSelectDate(cell.date);
                      onEditEvent(event);
                    }}
                    className={[
                      "flex w-full shrink-0 items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[10px] font-bold",
                      eventAccentClass(event.status),
                    ].join(" ")}
                  >
                    <span className="opacity-70">{event.time}</span>
                    <span className="truncate">{event.title}</span>
                  </button>
                ))}
                {extra > 0 && (
                  <button
                    type="button"
                    onClick={(clickEvent) => {
                      clickEvent.stopPropagation();
                      onSelectDate(cell.date);
                    }}
                    className="mt-auto shrink-0 px-1 py-0.5 text-left text-[10px] font-bold text-accent-blue hover:underline"
                  >
                    ещё {extra}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
