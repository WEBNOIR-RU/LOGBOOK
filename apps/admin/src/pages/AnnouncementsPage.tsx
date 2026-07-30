import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";

type Severity = "info" | "warning" | "critical";

type AnnouncementItem = {
  id: number;
  title: string;
  body: string;
  severity: Severity;
  is_active: boolean;
  deliver_banner: boolean;
  deliver_inbox: boolean;
  deliver_email: boolean;
  deliver_telegram: boolean;
  broadcast_status: string;
  broadcast_started_at: string | null;
  broadcast_finished_at: string | null;
  broadcast_stats: Record<string, number>;
  created_at: string;
  updated_at: string;
};

type FormState = {
  title: string;
  body: string;
  severity: Severity;
  is_active: boolean;
  deliver_banner: boolean;
  deliver_inbox: boolean;
  deliver_email: boolean;
  deliver_telegram: boolean;
};

const emptyForm = (): FormState => ({
  title: "",
  body: "",
  severity: "info",
  is_active: true,
  deliver_banner: true,
  deliver_inbox: false,
  deliver_email: false,
  deliver_telegram: false,
});

function statusLabel(status: string): string {
  switch (status) {
    case "queued":
      return "в очереди";
    case "sending":
      return "отправляется";
    case "sent":
      return "отправлено";
    case "failed":
      return "ошибка";
    default:
      return "черновик";
  }
}

function formatStats(stats: Record<string, number>): string {
  const parts: string[] = [];
  if (stats.inbox) parts.push(`inbox ${stats.inbox}`);
  if (stats.email) parts.push(`email ${stats.email}`);
  if (stats.telegram) parts.push(`tg ${stats.telegram}`);
  if (stats.errors) parts.push(`ошибок ${stats.errors}`);
  return parts.length ? parts.join(" · ") : "—";
}

export function AnnouncementsPage() {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendingId, setSendingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ items: AnnouncementItem[] }>("/announcements");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const startEdit = (row: AnnouncementItem) => {
    setEditingId(row.id);
    setForm({
      title: row.title,
      body: row.body,
      severity: row.severity,
      is_active: row.is_active,
      deliver_banner: row.deliver_banner,
      deliver_inbox: row.deliver_inbox,
      deliver_email: row.deliver_email,
      deliver_telegram: row.deliver_telegram,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm());
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingId == null) {
        await api<AnnouncementItem>("/announcements", {
          method: "POST",
          body: JSON.stringify(form),
        });
      } else {
        await api<AnnouncementItem>(`/announcements/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(form),
        });
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (id: number) => {
    if (!window.confirm("Удалить объявление?")) return;
    setError(null);
    try {
      await api(`/announcements/${id}`, { method: "DELETE" });
      if (editingId === id) resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка удаления");
    }
  };

  const sendBroadcast = async (row: AnnouncementItem, force: boolean) => {
    setSendingId(row.id);
    setError(null);
    try {
      await api<AnnouncementItem>(`/announcements/${row.id}/send`, {
        method: "POST",
        body: JSON.stringify({ force }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка отправки");
    } finally {
      setSendingId(null);
    }
  };

  const handleSendClick = (row: AnnouncementItem) => {
    const channels = [
      row.deliver_banner ? "баннер" : null,
      row.deliver_inbox ? "inbox" : null,
      row.deliver_email ? "email (только marketing_opt_in)" : null,
      row.deliver_telegram ? "Telegram (привязанные)" : null,
    ].filter(Boolean);
    if (channels.length === 0) {
      setError("Выберите хотя бы один канал доставки и сохраните");
      return;
    }
    const busy = ["queued", "sending", "sent"].includes(row.broadcast_status);
    const msg = busy
      ? `Рассылка уже «${statusLabel(row.broadcast_status)}». Отправить снова?\nКаналы: ${channels.join(", ")}`
      : `Поставить в очередь рассылку?\nКаналы: ${channels.join(", ")}`;
    if (!window.confirm(msg)) return;
    void sendBroadcast(row, busy);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-primary">Объявления</h1>
        <p className="mt-1 text-sm text-secondary">
          Баннер в рабочей области и рассылка (inbox / email / Telegram)
        </p>
      </div>

      {error ? (
        <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <form
        onSubmit={onSubmit}
        className="space-y-3 rounded border border-border bg-surface p-4"
      >
        <div className="text-sm font-medium text-primary">
          {editingId == null ? "Новое объявление" : `Редактирование #${editingId}`}
        </div>
        <input
          className="w-full rounded border border-border bg-transparent px-3 py-2 text-sm"
          placeholder="Заголовок"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          required
          maxLength={200}
        />
        <textarea
          className="min-h-24 w-full rounded border border-border bg-transparent px-3 py-2 text-sm"
          placeholder="Текст"
          value={form.body}
          onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
          required
          maxLength={4000}
        />
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-secondary">
            Важность
            <select
              className="rounded border border-border bg-transparent px-2 py-1"
              value={form.severity}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  severity: e.target.value as Severity,
                }))
              }
            >
              <option value="info">info</option>
              <option value="warning">warning</option>
              <option value="critical">critical</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-secondary">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) =>
                setForm((f) => ({ ...f, is_active: e.target.checked }))
              }
            />
            Активно
          </label>
        </div>

        <fieldset className="space-y-2 rounded border border-border/60 p-3">
          <legend className="px-1 text-xs font-medium uppercase tracking-wide text-secondary">
            Каналы рассылки
          </legend>
          <label className="flex items-start gap-2 text-sm text-secondary">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={form.deliver_banner}
              onChange={(e) =>
                setForm((f) => ({ ...f, deliver_banner: e.target.checked }))
              }
            />
            <span>
              Баннер в приложении
              <span className="block text-xs opacity-70">
                Показывать под шапкой рабочей области
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-secondary">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={form.deliver_inbox}
              onChange={(e) =>
                setForm((f) => ({ ...f, deliver_inbox: e.target.checked }))
              }
            />
            <span>
              Inbox + push
              <span className="block text-xs opacity-70">
                Всем активным пользователям
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-secondary">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={form.deliver_email}
              onChange={(e) =>
                setForm((f) => ({ ...f, deliver_email: e.target.checked }))
              }
            />
            <span>
              Email
              <span className="block text-xs opacity-70">
                Только пользователи с marketing_opt_in
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-secondary">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={form.deliver_telegram}
              onChange={(e) =>
                setForm((f) => ({ ...f, deliver_telegram: e.target.checked }))
              }
            />
            <span>
              Telegram
              <span className="block text-xs opacity-70">
                Только с привязанным ботом
              </span>
            </span>
          </label>
        </fieldset>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded bg-primary px-3 py-1.5 text-sm text-on-primary disabled:opacity-50"
          >
            {editingId == null ? "Создать" : "Сохранить"}
          </button>
          {editingId != null ? (
            <button
              type="button"
              onClick={resetForm}
              className="rounded border border-border px-3 py-1.5 text-sm"
            >
              Отмена
            </button>
          ) : null}
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-secondary">Загрузка…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-secondary">Пока нет объявлений</p>
      ) : (
        <ul className="divide-y divide-border rounded border border-border">
          {items.map((row) => (
            <li
              key={row.id}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-primary">{row.title}</span>
                  <span className="text-xs uppercase text-secondary">
                    {row.severity}
                  </span>
                  {!row.is_active ? (
                    <span className="text-xs text-secondary">выкл</span>
                  ) : null}
                  <span className="rounded bg-surface-container px-1.5 text-[11px] text-secondary">
                    {statusLabel(row.broadcast_status)}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-secondary">
                  {row.body}
                </p>
                <p className="mt-1 text-[11px] text-secondary">
                  Каналы:{" "}
                  {[
                    row.deliver_banner ? "баннер" : null,
                    row.deliver_inbox ? "inbox" : null,
                    row.deliver_email ? "email" : null,
                    row.deliver_telegram ? "tg" : null,
                  ]
                    .filter(Boolean)
                    .join(", ") || "—"}
                  {" · "}
                  {formatStats(row.broadcast_stats)}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded border border-border px-2 py-1 text-xs"
                  onClick={() => startEdit(row)}
                >
                  Изменить
                </button>
                <button
                  type="button"
                  className="rounded border border-border px-2 py-1 text-xs disabled:opacity-50"
                  disabled={sendingId === row.id}
                  onClick={() => handleSendClick(row)}
                >
                  {sendingId === row.id ? "Отправка…" : "Отправить"}
                </button>
                <button
                  type="button"
                  className="rounded border border-red-300 px-2 py-1 text-xs text-red-700"
                  onClick={() => void onDelete(row.id)}
                >
                  Удалить
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
