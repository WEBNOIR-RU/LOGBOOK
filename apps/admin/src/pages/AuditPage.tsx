import { useCallback, useEffect, useState } from "react";
import { api, type AuditItem } from "../lib/api";

type AuditResponse = {
  items: AuditItem[];
  total: number;
  page: number;
  page_size: number;
};

export function AuditPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [data, setData] = useState<AuditResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: "50",
      });
      if (action.trim()) params.set("action", action.trim());
      const res = await api<AuditResponse>(`/audit?${params}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    }
  }, [page, action]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold m-0">Аудит</h1>
          <p className="text-sm text-secondary mt-1 mb-0">
            Действия администраторов и SQL-запросы
          </p>
        </div>
        <label className="field min-w-[200px]">
          <span className="text-xs text-secondary">Фильтр action</span>
          <input
            value={action}
            onChange={(e) => {
              setPage(1);
              setAction(e.target.value);
            }}
            placeholder="sql.execute"
          />
        </label>
      </header>

      {error ? <p className="text-error text-sm">{error}</p> : null}

      <div className="panel overflow-auto max-h-[70vh]">
        <table className="data-table">
          <thead>
            <tr>
              <th>Время</th>
              <th>Кто</th>
              <th>Action</th>
              <th>SQL / params</th>
              <th>Rows</th>
              <th>Ошибка</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap text-xs">
                  {new Date(item.created_at).toLocaleString("ru-RU")}
                </td>
                <td className="text-xs">
                  {item.user_email ?? item.user_id}
                  {item.ip_address ? (
                    <div className="text-secondary">{item.ip_address}</div>
                  ) : null}
                </td>
                <td className="text-xs font-bold">{item.action}</td>
                <td className="text-xs max-w-md">
                  <pre className="m-0 whitespace-pre-wrap break-all font-mono text-[11px]">
                    {item.sql_text || item.params || "—"}
                  </pre>
                </td>
                <td className="tabular-nums text-xs">{item.rows_affected ?? "—"}</td>
                <td className="text-xs text-error max-w-xs">
                  {item.error ? (
                    <pre className="m-0 whitespace-pre-wrap break-all">{item.error}</pre>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={page <= 1}
          onClick={() => setPage((p) => p - 1)}
        >
          Назад
        </button>
        <span className="text-secondary">
          {page} / {totalPages} · всего {data?.total ?? 0}
        </span>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Вперёд
        </button>
      </div>
    </div>
  );
}
