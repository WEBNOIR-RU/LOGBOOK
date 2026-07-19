import { useMemo, useState } from "react";
import type { CalendarEvent } from "../../types";
import { Icon } from "../ui/Icon";

interface CalendarWidgetProps {
  events: CalendarEvent[];
}

const WEEKDAYS = [
  { id: "mon", label: "П" },
  { id: "tue", label: "В" },
  { id: "wed", label: "С" },
  { id: "thu", label: "Ч" },
  { id: "fri", label: "П" },
  { id: "sat", label: "С" },
  { id: "sun", label: "В" },
] as const;

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number) {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1;
}

export function CalendarWidget({ events }: CalendarWidgetProps) {
  const [currentDate, setCurrentDate] = useState(new Date(2025, 9, 6));

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const prevMonthDays = getDaysInMonth(year, month - 1);
  const eventDates = useMemo(
    () => new Set(events.map((e) => e.date)),
    [events],
  );

  const todayEvents = events.filter((e) => e.date === currentDate.getDate());

  const cells: { day: number; isCurrentMonth: boolean }[] = [];

  for (let i = firstDay - 1; i >= 0; i--) {
    cells.push({ day: prevMonthDays - i, isCurrentMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, isCurrentMonth: true });
  }
  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    cells.push({ day: d, isCurrentMonth: false });
  }

  const goToPrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const selectedDay = currentDate.getDate();

  return (
    <div className="bg-white border border-border-muted rounded-xl p-4 space-y-4 shadow-sm">
      <div className="flex justify-between items-center">
        <h4 className="font-bold text-[10px] uppercase tracking-wider">Календарь</h4>
        <div className="flex space-x-1">
          <button
            type="button"
            onClick={goToPrevMonth}
            className="p-1 hover:bg-black/5 rounded"
            aria-label="Предыдущий месяц"
          >
            <Icon name="chevron_left" className="text-[14px]" />
          </button>
          <button
            type="button"
            onClick={goToNextMonth}
            className="p-1 hover:bg-black/5 rounded"
            aria-label="Следующий месяц"
          >
            <Icon name="chevron_right" className="text-[14px]" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 text-center text-[8px] font-bold gap-y-2">
        {WEEKDAYS.map((day) => (
          <span key={day.id} className="opacity-40">
            {day.label}
          </span>
        ))}
        {cells.map((cell, idx) => {
          const isSelected = cell.isCurrentMonth && cell.day === selectedDay;
          const hasEvent = cell.isCurrentMonth && eventDates.has(cell.day);

          return (
            <span
              key={`${cell.day}-${idx}`}
              className={`relative ${!cell.isCurrentMonth ? "opacity-20" : ""}`}
            >
              {isSelected ? (
                <span className="bg-primary text-on-primary rounded-full w-4 h-4 flex items-center justify-center mx-auto">
                  {cell.day}
                </span>
              ) : (
                cell.day
              )}
              {hasEvent && !isSelected && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-0.5 h-0.5 bg-accent-blue rounded-full" />
              )}
            </span>
          );
        })}
      </div>

      <div className="space-y-2 pt-2 border-t border-border-muted">
        {todayEvents.length > 0 ? (
          todayEvents.map((event) => (
            <div key={event.id} className="flex items-start space-x-2">
              <div className="w-1.5 h-1.5 rounded-full bg-accent-blue mt-1 shrink-0" />
              <div>
                <p className="font-bold text-[10px]">{event.title}</p>
                <p className="text-[8px] opacity-50">
                  {event.time} • {event.status}
                </p>
              </div>
            </div>
          ))
        ) : (
          <p className="text-[8px] opacity-40">Нет событий на этот день</p>
        )}
      </div>
    </div>
  );
}
