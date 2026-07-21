import { useCallback, useEffect, useState } from "react";
import {
  fetchMySessions,
  revokeOtherSessions,
  revokeSession,
  type ApiSessionItem,
} from "../../lib/api";
import { logoutSession } from "../../lib/auth";
import { Icon } from "../ui/Icon";

function formatSessionTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ActiveSessionsSection() {
  const [sessions, setSessions] = useState<ApiSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | "others" | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSessions(await fetchMySessions());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить сессии");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleRevoke = async (session: ApiSessionItem) => {
    setBusyId(session.id);
    setError(null);
    try {
      await revokeSession(session.id);
      if (session.is_current) {
        await logoutSession();
        return;
      }
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось завершить сессию");
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setBusyId("others");
    setError(null);
    try {
      await revokeOtherSessions();
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Не удалось завершить другие сессии",
      );
    } finally {
      setBusyId(null);
    }
  };

  const otherCount = sessions.filter((item) => !item.is_current).length;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-bold text-on-surface">
            Активные сессии
          </h3>
          <p className="mt-0.5 text-[12px] text-on-surface-variant opacity-70">
            Устройства, где выполнен вход в аккаунт
          </p>
        </div>
        {otherCount > 0 ? (
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleRevokeOthers()}
            className="shrink-0 rounded-full border border-border-muted bg-white px-3 py-1.5 text-[11px] font-bold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-50"
          >
            {busyId === "others" ? "…" : "Выйти на других"}
          </button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-[12px] text-red-700">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="space-y-2">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="h-16 animate-pulse rounded-xl border border-border-muted bg-white/70"
            />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <p className="rounded-xl border border-border-muted bg-white/70 px-4 py-3 text-[12px] text-on-surface-variant opacity-70">
          Нет активных сессий. Перезайдите в аккаунт, чтобы увидеть это
          устройство.
        </p>
      ) : (
        <div className="space-y-2">
          {sessions.map((session) => (
            <div
              key={session.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-border-muted bg-white/80 px-4 py-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Icon
                    name="devices"
                    className="text-[15px] text-on-surface-variant opacity-60"
                  />
                  <p className="truncate text-[13px] font-semibold text-on-surface">
                    {session.device_label}
                  </p>
                  {session.is_current ? (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                      Текущая
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[11px] text-on-surface-variant opacity-70">
                  {session.ip_address ? `${session.ip_address} · ` : ""}
                  активность {formatSessionTime(session.last_active)}
                </p>
              </div>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleRevoke(session)}
                className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
              >
                {busyId === session.id
                  ? "…"
                  : session.is_current
                    ? "Выйти"
                    : "Завершить"}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
