import { useEffect, useState } from "react";
import { api, type SavedQuery, type SqlResult } from "../lib/api";

export function SqlPage() {
  const [sql, setSql] = useState("SELECT id, email, login FROM users LIMIT 20");
  const [result, setResult] = useState<SqlResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [saved, setSaved] = useState<SavedQuery[]>([]);
  const [saveTitle, setSaveTitle] = useState("");

  async function loadSaved() {
    try {
      const list = await api<SavedQuery[]>("/saved-queries");
      setSaved(list);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    void loadSaved();
  }, []);

  async function run() {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const res = await api<SqlResult>("/sql/execute", {
        method: "POST",
        body: JSON.stringify({ sql }),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setRunning(false);
    }
  }

  async function saveQuery() {
    if (!saveTitle.trim()) return;
    try {
      await api("/saved-queries", {
        method: "POST",
        body: JSON.stringify({ title: saveTitle.trim(), sql_text: sql }),
      });
      setSaveTitle("");
      await loadSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения");
    }
  }

  async function removeSaved(id: number) {
    try {
      await api(`/saved-queries/${id}`, { method: "DELETE" });
      await loadSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold m-0">SQL Console</h1>
        <p className="text-sm text-secondary mt-1 mb-0">
          SELECT / INSERT / UPDATE / DELETE · DDL запрещён · всё пишется в аудит
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_240px]">
        <div className="space-y-3">
          <label className="field">
            <span className="text-xs text-secondary">Запрос</span>
            <textarea
              rows={10}
              className="font-mono text-sm"
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              spellCheck={false}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={running} onClick={run}>
              {running ? "Выполнение…" : "Выполнить"}
            </button>
            <input
              className="border border-border-muted px-3 py-2 text-sm min-w-[160px]"
              placeholder="Название для сохранения"
              value={saveTitle}
              onChange={(e) => setSaveTitle(e.target.value)}
            />
            <button type="button" className="btn btn-ghost" onClick={saveQuery}>
              Сохранить
            </button>
          </div>
          {error ? <p className="text-error text-sm">{error}</p> : null}
          {result ? (
            <div className="space-y-2">
              <p className="text-xs text-secondary m-0">
                {result.statement_type} · affected {result.rows_affected ?? "—"}
                {result.truncated ? " · обрезано" : ""}
              </p>
              {result.columns.length > 0 ? (
                <div className="panel overflow-auto max-h-[50vh]">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {result.columns.map((c) => (
                          <th key={c}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((row, i) => (
                        <tr key={i}>
                          {result.columns.map((c) => (
                            <td key={c}>
                              {row[c] == null ? (
                                <span className="text-secondary">NULL</span>
                              ) : (
                                String(row[c])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm">Готово.</p>
              )}
            </div>
          ) : null}
        </div>

        <aside className="panel p-3 space-y-2 h-fit">
          <h2 className="text-sm font-bold m-0">Сохранённые</h2>
          {saved.length === 0 ? (
            <p className="text-xs text-secondary">Пока пусто</p>
          ) : (
            saved.map((q) => (
              <div key={q.id} className="border-b border-border-muted pb-2">
                <button
                  type="button"
                  className="text-left text-sm w-full hover:underline"
                  onClick={() => setSql(q.sql_text)}
                >
                  {q.title}
                </button>
                <button
                  type="button"
                  className="text-[11px] text-secondary"
                  onClick={() => removeSaved(q.id)}
                >
                  удалить
                </button>
              </div>
            ))
          )}
        </aside>
      </div>
    </div>
  );
}
