import { eventAccentClass, monthNominative } from "../../lib/calendar";
import type { CalendarDayRecord, CalendarEvent } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

function dayRecordIcon(kind: CalendarDayRecord["kind"]): string {
  if (kind === "protocol") return "newspaper";
  if (kind === "file") return "attach";
  return "note_add";
}

interface DayDetailModalProps {
  open: boolean;
  date: Date;
  events: CalendarEvent[];
  dayRecords: CalendarDayRecord[];
  onClose: () => void;
  onEditEvent: (event: CalendarEvent) => void;
  onOpenDayRecord?: (record: CalendarDayRecord) => void;
  onCreateEvent: () => void;
}

export function DayDetailModal({
  open,
  date,
  events,
  dayRecords,
  onClose,
  onEditEvent,
  onOpenDayRecord,
  onCreateEvent,
}: DayDetailModalProps) {
  const isEmpty = events.length === 0 && dayRecords.length === 0;

  return (
    <Modal open={open} onClose={onClose} panelClassName="max-w-md">
      <div className="space-y-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-on-surface-variant opacity-50">
            {date.toLocaleDateString("ru-RU", { weekday: "long" })}
          </p>
          <h2 className="mt-1 text-[18px] font-bold text-on-surface">
            {date.getDate()} {monthNominative(date.getMonth()).toLowerCase()}{" "}
            {date.getFullYear()}
          </h2>
          <p className="mt-1 text-[12px] text-on-surface-variant opacity-60">
            {isEmpty
              ? "Нет событий и записей"
              : [
                  events.length > 0 ? `${events.length} событий` : null,
                  dayRecords.length > 0 ? `${dayRecords.length} записей` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
          </p>
        </div>

        <div className="max-h-[50dvh] space-y-2 overflow-y-auto overscroll-contain">
          {events.map((event) => (
            <button
              key={event.id}
              type="button"
              onClick={() => {
                onClose();
                onEditEvent(event);
              }}
              className={[
                "flex w-full flex-col gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-opacity hover:opacity-90",
                eventAccentClass(event.status),
              ].join(" ")}
            >
              <span className="truncate text-[13px] font-bold">{event.title}</span>
              <span className="text-[11px] opacity-70">
                {event.time}
                {event.endTime ? `–${event.endTime}` : ""} · {event.status}
              </span>
            </button>
          ))}

          {dayRecords.map((record) => (
            <button
              key={record.id}
              type="button"
              onClick={() => {
                onClose();
                onOpenDayRecord?.(record);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl border border-border-muted bg-surface-panel/60 px-3 py-2.5 text-left transition-colors hover:border-accent-blue/30 hover:bg-accent-blue/[0.04]"
            >
              <span
                className={[
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                  record.kind === "protocol"
                    ? "bg-accent-blue/15 text-accent-blue"
                    : record.kind === "file"
                      ? "bg-accent-emerald/15 text-accent-emerald"
                      : "bg-on-surface/10 text-on-surface/50",
                ].join(" ")}
              >
                <Icon name={dayRecordIcon(record.kind)} className="text-[14px]" />
              </span>
              <span className="min-w-0 truncate text-[13px] font-bold text-on-surface">
                {record.title}
              </span>
            </button>
          ))}

          {isEmpty && (
            <div className="rounded-xl border border-dashed border-border-muted px-4 py-8 text-center">
              <p className="text-[12px] text-on-surface-variant opacity-60">
                На этот день пока ничего не запланировано
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onCreateEvent();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
        >
          <Icon name="add" className="text-[14px]" />
          Добавить событие
        </button>
      </div>
    </Modal>
  );
}
