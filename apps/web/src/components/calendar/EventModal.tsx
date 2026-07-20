import { useEffect, useRef, useState } from "react";
import {
  createCalendarEventId,
  defaultEndTime,
  formatDateKey,
} from "../../lib/calendar";
import type { CalendarEvent } from "../../types";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";

const STATUS_OPTIONS = ["Запланировано", "Активно", "Завершено"] as const;

export interface EventFormPayload {
  title: string;
  dateKey: string;
  time: string;
  endTime: string;
  status: string;
  description: string;
}

interface EventModalProps {
  open: boolean;
  mode: "create" | "edit";
  initial?: Partial<CalendarEvent> | null;
  defaultDateKey?: string;
  defaultTime?: string;
  onClose: () => void;
  onSave: (payload: EventFormPayload, eventId?: string) => void;
  onDelete?: (eventId: string) => void;
}

export function EventModal({
  open,
  mode,
  initial,
  defaultDateKey,
  defaultTime = "10:00",
  onClose,
  onSave,
  onDelete,
}: EventModalProps) {
  const [title, setTitle] = useState("");
  const [dateKey, setDateKey] = useState(formatDateKey(new Date()));
  const [time, setTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [status, setStatus] = useState<string>("Запланировано");
  const [description, setDescription] = useState("");
  const [hasError, setHasError] = useState(false);
  const editingIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    editingIdRef.current = mode === "edit" ? initial?.id : undefined;
    const start = initial?.time ?? defaultTime;
    setTitle(initial?.title ?? "");
    setDateKey(initial?.dateKey ?? defaultDateKey ?? formatDateKey(new Date()));
    setTime(start);
    setEndTime(initial?.endTime ?? defaultEndTime(start));
    setStatus(initial?.status ?? "Запланировано");
    setDescription(initial?.description ?? "");
    setHasError(false);
  }, [open, mode, initial, defaultDateKey, defaultTime]);

  const handleSubmit = () => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      setHasError(true);
      window.setTimeout(() => setHasError(false), 1500);
      return;
    }

    onSave(
      {
        title: nextTitle,
        dateKey,
        time,
        endTime,
        status,
        description: description.trim(),
      },
      editingIdRef.current,
    );
  };

  return (
    <Modal open={open} onClose={onClose} panelClassName="max-w-md">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-bold text-on-surface">
            {mode === "create" ? "Новое событие" : "Редактировать событие"}
          </h3>
          <p className="mt-0.5 text-[12px] text-on-surface-variant opacity-60">
            Встреча, созвон или запись из рабочей области
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
          aria-label="Закрыть"
        >
          <Icon name="close" className="text-[14px]" />
        </button>
      </div>

      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-on-surface-variant opacity-55">
            Название
          </span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Например, Sync с командой"
            className={[
              "w-full rounded-xl border bg-white px-3 py-2.5 text-[13px] outline-none transition-colors",
              hasError
                ? "border-error focus:border-error"
                : "border-border-muted focus:border-accent-blue/50",
            ].join(" ")}
          />
        </label>

        <div className="grid grid-cols-3 gap-2">
          <label className="col-span-3 block sm:col-span-1">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-on-surface-variant opacity-55">
              Дата
            </span>
            <input
              type="date"
              value={dateKey}
              onChange={(event) => setDateKey(event.target.value)}
              className="w-full rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] outline-none focus:border-accent-blue/50"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-on-surface-variant opacity-55">
              Начало
            </span>
            <input
              type="time"
              value={time}
              onChange={(event) => {
                setTime(event.target.value);
                if (!initial?.endTime) {
                  setEndTime(defaultEndTime(event.target.value));
                }
              }}
              className="w-full rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] outline-none focus:border-accent-blue/50"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-on-surface-variant opacity-55">
              Конец
            </span>
            <input
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              className="w-full rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] outline-none focus:border-accent-blue/50"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-on-surface-variant opacity-55">
            Статус
          </span>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setStatus(option)}
                className={[
                  "rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors",
                  status === option
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border-muted bg-white text-on-surface hover:bg-surface-container",
                ].join(" ")}
              >
                {option}
              </button>
            ))}
          </div>
        </label>

        <label className="block">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-on-surface-variant opacity-55">
            Описание
          </span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            placeholder="Необязательно"
            className="w-full resize-none rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] outline-none focus:border-accent-blue/50"
          />
        </label>
      </div>

      <div className="mt-5 flex items-center justify-between gap-2">
        {mode === "edit" && initial?.id && onDelete ? (
          <button
            type="button"
            onClick={() => onDelete(initial.id!)}
            className="flex h-9 items-center gap-1.5 rounded-full border border-error/20 bg-error-container/40 px-3 text-[11px] font-bold text-on-error-container transition-colors hover:bg-error-container/70"
          >
            <Icon name="delete" className="text-[13px]" />
            Удалить
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-full border border-border-muted bg-white px-3.5 text-[11px] font-bold transition-colors hover:bg-surface-container"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="h-9 rounded-full bg-primary px-3.5 text-[11px] font-bold text-on-primary transition-opacity hover:opacity-90"
          >
            {mode === "create" ? "Создать" : "Сохранить"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function buildEventFromPayload(
  payload: EventFormPayload,
  id?: string,
): CalendarEvent {
  return {
    id: id ?? createCalendarEventId(),
    title: payload.title,
    dateKey: payload.dateKey,
    time: payload.time,
    endTime: payload.endTime,
    status: payload.status,
    ...(payload.description ? { description: payload.description } : {}),
  };
}
