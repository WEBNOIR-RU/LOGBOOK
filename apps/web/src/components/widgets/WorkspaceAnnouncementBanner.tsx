import { useCallback, useEffect, useState } from "react";
import {
  dismissAnnouncement,
  fetchActiveAnnouncements,
  type WorkspaceAnnouncement,
} from "../../lib/api";

const severityClass: Record<string, string> = {
  info: "border-border bg-surface text-primary",
  warning: "border-amber-400/60 bg-amber-50 text-amber-950",
  critical: "border-red-400/60 bg-red-50 text-red-950",
};

export function WorkspaceAnnouncementBanner() {
  const [items, setItems] = useState<WorkspaceAnnouncement[]>([]);

  const load = useCallback(async () => {
    try {
      const rows = await fetchActiveAnnouncements();
      setItems(rows);
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (items.length === 0) return null;

  const onDismiss = async (id: number) => {
    setItems((prev) => prev.filter((row) => row.id !== id));
    try {
      await dismissAnnouncement(id);
    } catch {
      void load();
    }
  };

  return (
    <div className="shrink-0 space-y-2 px-3 pb-2 pt-1 sm:px-4">
      {items.map((row) => (
        <div
          key={row.id}
          role="status"
          className={`flex items-start gap-3 rounded border px-3 py-2 text-sm ${
            severityClass[row.severity] ?? severityClass.info
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="font-medium">{row.title}</div>
            <p className="mt-0.5 whitespace-pre-wrap text-[13px] opacity-90">
              {row.body}
            </p>
          </div>
          <button
            type="button"
            className="shrink-0 rounded px-1.5 py-0.5 text-xs opacity-70 hover:opacity-100"
            aria-label="Скрыть объявление"
            onClick={() => void onDismiss(row.id)}
          >
            Закрыть
          </button>
        </div>
      ))}
    </div>
  );
}
