import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";

type BackupFile = {
  name: string;
  size_bytes: number;
  modified_at: string;
};

type BackupSettings = {
  enabled: boolean;
  schedule_hour: number;
  schedule_minute: number;
  retention_days: number;
  include_database: boolean;
  include_media: boolean;
  keep_logs_days: number;
  last_run_at: string | null;
  last_run_status: string | null;
  last_run_error: string | null;
};

type BackupOverview = {
  settings: BackupSettings;
  next_run_at: string | null;
  backup_dir: string;
  pg_dump_available: boolean;
  files: BackupFile[];
  logs: BackupFile[];
  total_size_bytes: number;
};

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("ru-RU");
  } catch {
    return iso;
  }
}

export function BackupsPage() {
  const [data, setData] = useState<BackupOverview | null>(null);
  const [draft, setDraft] = useState<BackupSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logTail, setLogTail] = useState<{ name: string; content: string } | null>(
    null,
  );
  const [savedFlash, setSavedFlash] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<BackupOverview>("/backups");
      setData(res);
      setDraft(res.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveSettings() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await api("/backups/settings", {
        method: "PUT",
        body: JSON.stringify({
          enabled: draft.enabled,
          schedule_hour: draft.schedule_hour,
          schedule_minute: draft.schedule_minute,
          retention_days: draft.retention_days,
          include_database: draft.include_database,
          include_media: draft.include_media,
          keep_logs_days: draft.keep_logs_days,
        }),
      });
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 1800);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения");
    } finally {
      setBusy(false);
    }
  }

  async function runNow() {
    if (!confirm("Запустить бэкап сейчас?")) return;
    setBusy(true);
    setError(null);
    try {
      await api("/backups/run", { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка бэкапа");
    } finally {
      setBusy(false);
    }
  }

  async function cleanup() {
    if (!confirm("Удалить файлы и логи старше срока хранения?")) return;
    setBusy(true);
    setError(null);
    try {
      await api("/backups/cleanup", { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка очистки");
    } finally {
      setBusy(false);
    }
  }

  async function removeFile(name: string) {
    if (!confirm(`Удалить бэкап ${name}?`)) return;
    try {
      await api(`/backups/files/${encodeURIComponent(name)}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка удаления");
    }
  }

  async function removeLog(name: string) {
    if (!confirm(`Удалить лог ${name}?`)) return;
    try {
      await api(`/backups/logs/${encodeURIComponent(name)}`, { method: "DELETE" });
      if (logTail?.name === name) setLogTail(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка удаления");
    }
  }

  async function openLog(name: string) {
    try {
      const res = await api<{ name: string; content: string }>(
        `/backups/logs/${encodeURIComponent(name)}/tail?lines=300`,
      );
      setLogTail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка чтения лога");
    }
  }

  if (!data || !draft) {
    return <p className="text-secondary">{error ?? "Загрузка…"}</p>;
  }

  const s = data.settings;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Бэкапы</h1>
          <p className="page-sub">
            Расписание, файлы и логи · {data.backup_dir}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={busy} onClick={runNow}>
            Запустить сейчас
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={cleanup}
          >
            Очистить по retention
          </button>
        </div>
      </header>

      {error ? <p className="text-error text-sm m-0">{error}</p> : null}

      <section className="grid gap-4 md:grid-cols-3">
        <div className="soft-panel">
          <div className="text-xs text-secondary mb-1">Движок</div>
          <div className="font-bold text-sm">
            {data.pg_dump_available ? "pg_dump" : "SQL fallback"}
          </div>
          <div className="text-[11px] text-secondary mt-1">
            {data.pg_dump_available
              ? "Кастомный формат Postgres"
              : "gzip SQL (нет pg_dump в контейнере)"}
          </div>
        </div>
        <div className="soft-panel">
          <div className="text-xs text-secondary mb-1">Последний запуск</div>
          <div className="font-bold text-sm">{formatWhen(s.last_run_at)}</div>
          <div className="text-[11px] text-secondary mt-1">
            {s.last_run_status ?? "—"}
            {s.last_run_error ? ` · ${s.last_run_error}` : ""}
          </div>
        </div>
        <div className="soft-panel">
          <div className="text-xs text-secondary mb-1">Следующий / объём</div>
          <div className="font-bold text-sm">{formatWhen(data.next_run_at)}</div>
          <div className="text-[11px] text-secondary mt-1">
            {formatBytes(data.total_size_bytes)} на диске
          </div>
        </div>
      </section>

      <section className="soft-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title m-0">Настройки</h2>
          <div className="flex items-center gap-2">
            {savedFlash ? (
              <span className="text-xs text-secondary">Сохранено</span>
            ) : null}
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={saveSettings}
            >
              Сохранить
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
          />
          Автобэкап по расписанию (UTC)
        </label>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="field">
            <span className="text-xs text-secondary">Час (UTC)</span>
            <input
              type="number"
              min={0}
              max={23}
              value={draft.schedule_hour}
              onChange={(e) =>
                setDraft({ ...draft, schedule_hour: Number(e.target.value) })
              }
            />
          </label>
          <label className="field">
            <span className="text-xs text-secondary">Минута</span>
            <input
              type="number"
              min={0}
              max={59}
              value={draft.schedule_minute}
              onChange={(e) =>
                setDraft({ ...draft, schedule_minute: Number(e.target.value) })
              }
            />
          </label>
          <label className="field">
            <span className="text-xs text-secondary">Хранить бэкапы, дней</span>
            <input
              type="number"
              min={1}
              max={3650}
              value={draft.retention_days}
              onChange={(e) =>
                setDraft({ ...draft, retention_days: Number(e.target.value) })
              }
            />
          </label>
          <label className="field">
            <span className="text-xs text-secondary">Хранить логи, дней</span>
            <input
              type="number"
              min={1}
              max={3650}
              value={draft.keep_logs_days}
              onChange={(e) =>
                setDraft({ ...draft, keep_logs_days: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={draft.include_database}
              onChange={(e) =>
                setDraft({ ...draft, include_database: e.target.checked })
              }
            />
            База данных
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={draft.include_media}
              onChange={(e) =>
                setDraft({ ...draft, include_media: e.target.checked })
              }
            />
            Медиафайлы (аудио документов и аватары пользователей)
          </label>
        </div>
        <p className="mt-2 text-xs text-secondary m-0">
          Аватары лежат в MEDIA_ROOT/avatars/ как WebP — только на диске, не в SQL.
          Для восстановления нужны и дамп БД, и media-архив.
        </p>
      </section>

      <section className="soft-panel overflow-auto">
        <h2 className="section-title">Файлы бэкапов</h2>
        {data.files.length === 0 ? (
          <p className="text-sm text-secondary m-0">Пока пусто — запусти бэкап.</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Имя</th>
                <th>Размер</th>
                <th>Изменён</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.files.map((f) => (
                <tr key={f.name}>
                  <td className="font-mono text-xs">{f.name}</td>
                  <td className="tabular-nums text-xs">{formatBytes(f.size_bytes)}</td>
                  <td className="text-xs whitespace-nowrap">
                    {formatWhen(f.modified_at)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost text-xs"
                      onClick={() => removeFile(f.name)}
                    >
                      Удалить
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="soft-panel overflow-auto">
          <h2 className="section-title">Логи</h2>
          {data.logs.length === 0 ? (
            <p className="text-sm text-secondary m-0">Логов нет.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Имя</th>
                  <th>Размер</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.logs.map((f) => (
                  <tr key={f.name}>
                    <td className="font-mono text-xs">{f.name}</td>
                    <td className="tabular-nums text-xs">
                      {formatBytes(f.size_bytes)}
                    </td>
                    <td className="whitespace-nowrap">
                      <button
                        type="button"
                        className="btn btn-ghost text-xs"
                        onClick={() => openLog(f.name)}
                      >
                        Открыть
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost text-xs"
                        onClick={() => removeLog(f.name)}
                      >
                        ⌫
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="soft-panel">
          <h2 className="section-title">Просмотр лога</h2>
          {logTail ? (
            <>
              <div className="text-xs text-secondary mb-2 font-mono">{logTail.name}</div>
              <pre className="log-tail m-0">{logTail.content || "(пусто)"}</pre>
            </>
          ) : (
            <p className="text-sm text-secondary m-0">Выбери лог слева.</p>
          )}
        </div>
      </section>
    </div>
  );
}
