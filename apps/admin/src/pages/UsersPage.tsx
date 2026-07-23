import { useCallback, useEffect, useState } from "react";
import { api, type UserItem } from "../lib/api";

type ListResponse = {
  items: UserItem[];
  total: number;
  page: number;
  page_size: number;
};

export function UsersPage() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<UserItem | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: "25",
      });
      if (q.trim()) params.set("q", q.trim());
      const res = await api<ListResponse>(`/users?${params}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    }
  }, [page, q]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveSelected() {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await api<UserItem>(`/users/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: selected.name,
          surname: selected.surname,
          is_active: selected.is_active,
          is_platform_admin: selected.is_platform_admin,
          plan_id: selected.plan_id,
          status: selected.status,
        }),
      });
      setSelected(updated);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  }

  async function revokeSessions() {
    if (!selected) return;
    if (!confirm(`Отозвать все сессии пользователя ${selected.email}?`)) return;
    try {
      await api(`/users/${selected.id}/revoke-sessions`, { method: "POST" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold m-0">Пользователи</h1>
          <p className="text-sm text-secondary mt-1 mb-0">
            Поиск, редактирование и управление доступом
          </p>
        </div>
        <label className="field min-w-[220px]">
          <span className="text-xs text-secondary">Поиск</span>
          <input
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="email, логин, имя"
          />
        </label>
      </header>

      {error ? <p className="text-error text-sm">{error}</p> : null}

      <div className="panel overflow-auto max-h-[70vh]">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Email</th>
              <th>Логин</th>
              <th>Имя</th>
              <th>План</th>
              <th>Активен</th>
              <th>Admin</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((u) => (
              <tr
                key={u.id}
                className="cursor-pointer hover:bg-surface-panel"
                onClick={() => setSelected({ ...u })}
              >
                <td className="tabular-nums">{u.id}</td>
                <td>{u.email}</td>
                <td>{u.login}</td>
                <td>
                  {[u.name, u.surname].filter(Boolean).join(" ") || "—"}
                </td>
                <td className="text-secondary">{u.plan_slug ?? u.plan_id}</td>
                <td>{u.is_active ? "да" : "нет"}</td>
                <td>{u.is_platform_admin ? "да" : "нет"}</td>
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

      {selected ? (
        <>
          <div className="drawer-backdrop" onClick={() => setSelected(null)} />
          <aside className="drawer space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold m-0">Пользователь #{selected.id}</h2>
                <p className="text-xs text-secondary m-0 mt-1">{selected.email}</p>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>
                ✕
              </button>
            </div>

            <label className="field">
              <span className="text-xs text-secondary">Имя</span>
              <input
                value={selected.name ?? ""}
                onChange={(e) => setSelected({ ...selected, name: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">Фамилия</span>
              <input
                value={selected.surname ?? ""}
                onChange={(e) => setSelected({ ...selected, surname: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">Статус</span>
              <input
                value={selected.status}
                onChange={(e) => setSelected({ ...selected, status: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">Plan ID</span>
              <input
                type="number"
                value={selected.plan_id}
                onChange={(e) =>
                  setSelected({ ...selected, plan_id: Number(e.target.value) })
                }
              />
            </label>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.is_active}
                onChange={(e) =>
                  setSelected({ ...selected, is_active: e.target.checked })
                }
              />
              Активен
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.is_platform_admin}
                onChange={(e) =>
                  setSelected({ ...selected, is_platform_admin: e.target.checked })
                }
              />
              Platform admin
            </label>

            <div className="flex flex-col gap-2 pt-2">
              <button type="button" className="btn" disabled={saving} onClick={saveSelected}>
                {saving ? "Сохранение…" : "Сохранить"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={revokeSessions}>
                Отозвать сессии приложения
              </button>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
