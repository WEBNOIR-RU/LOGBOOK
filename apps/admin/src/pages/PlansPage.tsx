import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";

type PlanLimitItem = {
  limit_key: string;
  limit_value: number;
};

type PlanItem = {
  id: number;
  title: string;
  slug: string;
  price_rub_month: number;
  is_active: boolean;
  description: string;
  sort_order: number;
  is_public: boolean;
  badge: string | null;
  features: string[];
  limits: PlanLimitItem[];
  users_count: number;
};

type PlanForm = {
  title: string;
  slug: string;
  price_rub_month: number;
  is_active: boolean;
  description: string;
  sort_order: number;
  is_public: boolean;
  badge: string;
  featuresText: string;
  limits: Record<string, number>;
  unlimited: Record<string, boolean>;
};

const UNLIMITED = 100_000;

const LIMIT_FIELDS: {
  key: string;
  label: string;
  allowUnlimited: boolean;
  isToggle?: boolean;
}[] = [
  { key: "max_audio_hours_month", label: "Аудио, ч/мес", allowUnlimited: true },
  {
    key: "max_documents_per_folder",
    label: "Файлов в папке",
    allowUnlimited: true,
  },
  {
    key: "max_chat_requests_month",
    label: "Чат-запросов / мес",
    allowUnlimited: true,
  },
  {
    key: "max_folder_chat_requests_month",
    label: "Чат по папке / мес",
    allowUnlimited: true,
  },
  {
    key: "max_meeting_duration_minutes",
    label: "Макс. длительность встречи, мин",
    allowUnlimited: true,
  },
  {
    key: "max_upload_mb",
    label: "Макс. размер файла, МБ",
    allowUnlimited: false,
  },
  {
    key: "retention_days",
    label: "Хранение, дней (0 = бессрочно)",
    allowUnlimited: false,
  },
  {
    key: "allow_team_company",
    label: "Можно создавать компанию",
    allowUnlimited: false,
    isToggle: true,
  },
];

const DEFAULT_LIMITS: Record<string, number> = {
  max_audio_hours_month: 3,
  max_documents_per_folder: 3,
  max_chat_requests_month: 30,
  max_folder_chat_requests_month: 10,
  max_meeting_duration_minutes: 45,
  max_upload_mb: 50,
  retention_days: 14,
  allow_team_company: 0,
};

function emptyForm(): PlanForm {
  const unlimited: Record<string, boolean> = {};
  for (const field of LIMIT_FIELDS) {
    unlimited[field.key] = false;
  }
  return {
    title: "",
    slug: "",
    price_rub_month: 0,
    is_active: true,
    description: "",
    sort_order: 0,
    is_public: true,
    badge: "",
    featuresText: "",
    limits: { ...DEFAULT_LIMITS },
    unlimited,
  };
}

function formFromPlan(plan: PlanItem): PlanForm {
  const limits = { ...DEFAULT_LIMITS };
  const unlimited: Record<string, boolean> = {};
  for (const field of LIMIT_FIELDS) {
    const found = plan.limits.find((row) => row.limit_key === field.key);
    const value = found?.limit_value ?? DEFAULT_LIMITS[field.key] ?? 0;
    if (field.allowUnlimited && value >= UNLIMITED) {
      unlimited[field.key] = true;
      limits[field.key] = UNLIMITED;
    } else {
      unlimited[field.key] = false;
      limits[field.key] = value;
    }
  }
  return {
    title: plan.title,
    slug: plan.slug,
    price_rub_month: plan.price_rub_month,
    is_active: plan.is_active,
    description: plan.description ?? "",
    sort_order: plan.sort_order,
    is_public: plan.is_public,
    badge: plan.badge ?? "",
    featuresText: (plan.features ?? []).join("\n"),
    limits,
    unlimited,
  };
}

function payloadFromForm(form: PlanForm) {
  const limits: Record<string, number> = {};
  for (const field of LIMIT_FIELDS) {
    if (field.isToggle) {
      limits[field.key] = form.limits[field.key] ? 1 : 0;
      continue;
    }
    if (field.allowUnlimited && form.unlimited[field.key]) {
      limits[field.key] = UNLIMITED;
    } else {
      limits[field.key] = Number(form.limits[field.key] ?? 0);
    }
  }
  return {
    title: form.title.trim(),
    slug: form.slug.trim().toLowerCase(),
    price_rub_month: Number(form.price_rub_month) || 0,
    is_active: form.is_active,
    description: form.description.trim(),
    sort_order: Number(form.sort_order) || 0,
    is_public: form.is_public,
    badge: form.badge.trim() || null,
    features: form.featuresText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
    limits,
  };
}

function formatLimit(key: string, value: number): string {
  if (key === "allow_team_company") return value >= 1 ? "да" : "нет";
  if (key === "retention_days") return value <= 0 ? "∞" : String(value);
  if (value >= UNLIMITED) return "∞";
  return String(value);
}

export function PlansPage() {
  const [items, setItems] = useState<PlanItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<PlanItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<PlanForm>(emptyForm);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api<{ items: PlanItem[] }>("/plans");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const drawerOpen = creating || editing != null;

  const drawerTitle = useMemo(() => {
    if (creating) return "Новый тариф";
    if (editing) return `Тариф #${editing.id}`;
    return "";
  }, [creating, editing]);

  function openCreate() {
    setEditing(null);
    setCreating(true);
    setForm(emptyForm());
    setError(null);
  }

  function openEdit(plan: PlanItem) {
    setCreating(false);
    setEditing(plan);
    setForm(formFromPlan(plan));
    setError(null);
  }

  function closeDrawer() {
    if (saving) return;
    setCreating(false);
    setEditing(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = payloadFromForm(form);
      if (creating) {
        await api<PlanItem>("/plans", {
          method: "POST",
          body: JSON.stringify(body),
        });
      } else if (editing) {
        await api<PlanItem>(`/plans/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
      }
      closeDrawer();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  }

  async function removePlan() {
    if (!editing) return;
    if (!confirm(`Удалить тариф «${editing.title}»?`)) return;
    setSaving(true);
    setError(null);
    try {
      await api(`/plans/${editing.id}`, { method: "DELETE" });
      closeDrawer();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка удаления");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold m-0">Тарифы</h1>
          <p className="text-sm text-secondary mt-1 mb-0">
            Создание, лимиты и маркетинговые описания планов
          </p>
        </div>
        <button type="button" className="btn" onClick={openCreate}>
          Создать тариф
        </button>
      </header>

      {error ? <p className="text-error text-sm">{error}</p> : null}

      <div className="panel overflow-auto max-h-[70vh]">
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Название</th>
              <th>Slug</th>
              <th>₽/мес</th>
              <th>Активен</th>
              <th>Публичный</th>
              <th>Badge</th>
              <th>Users</th>
              <th>Лимиты</th>
            </tr>
          </thead>
          <tbody>
            {items.map((plan) => (
              <tr
                key={plan.id}
                className="cursor-pointer hover:bg-surface-panel"
                onClick={() => openEdit(plan)}
              >
                <td className="tabular-nums text-secondary">{plan.sort_order}</td>
                <td className="font-medium">{plan.title}</td>
                <td className="text-secondary">{plan.slug}</td>
                <td className="tabular-nums">{plan.price_rub_month}</td>
                <td>{plan.is_active ? "да" : "нет"}</td>
                <td>{plan.is_public ? "да" : "нет"}</td>
                <td className="text-secondary">{plan.badge || "—"}</td>
                <td className="tabular-nums">{plan.users_count}</td>
                <td className="text-xs text-secondary max-w-[16rem]">
                  {plan.limits
                    .slice(0, 4)
                    .map((row) => `${row.limit_key.split("_").slice(-2).join("_")}=${formatLimit(row.limit_key, row.limit_value)}`)
                    .join(" · ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {drawerOpen ? (
        <>
          <div className="drawer-backdrop" onClick={closeDrawer} />
          <aside className="drawer space-y-4 overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold m-0">{drawerTitle}</h2>
                {editing ? (
                  <p className="text-xs text-secondary m-0 mt-1">
                    {editing.users_count} пользователь(ей) на тарифе
                  </p>
                ) : null}
              </div>
              <button type="button" className="btn btn-ghost" onClick={closeDrawer}>
                ✕
              </button>
            </div>

            <label className="field">
              <span className="text-xs text-secondary">Название</span>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">Slug</span>
              <input
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="start"
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">Цена, ₽/мес</span>
              <input
                type="number"
                min={0}
                value={form.price_rub_month}
                onChange={(e) =>
                  setForm({
                    ...form,
                    price_rub_month: Number(e.target.value),
                  })
                }
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">Описание</span>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">Порядок</span>
              <input
                type="number"
                value={form.sort_order}
                onChange={(e) =>
                  setForm({ ...form, sort_order: Number(e.target.value) })
                }
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">Badge</span>
              <input
                value={form.badge}
                onChange={(e) => setForm({ ...form, badge: e.target.value })}
                placeholder="best_seller"
              />
            </label>
            <label className="field">
              <span className="text-xs text-secondary">
                Features (по строке)
              </span>
              <textarea
                rows={4}
                value={form.featuresText}
                onChange={(e) =>
                  setForm({ ...form, featuresText: e.target.value })
                }
              />
            </label>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) =>
                  setForm({ ...form, is_active: e.target.checked })
                }
              />
              Активен
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_public}
                onChange={(e) =>
                  setForm({ ...form, is_public: e.target.checked })
                }
              />
              Публичный (в прайсе)
            </label>

            <div className="space-y-3 pt-2 border-t border-border-muted">
              <h3 className="text-sm font-bold m-0">Лимиты</h3>
              {LIMIT_FIELDS.map((field) => (
                <div key={field.key} className="space-y-1">
                  {field.isToggle ? (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={(form.limits[field.key] ?? 0) >= 1}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            limits: {
                              ...form.limits,
                              [field.key]: e.target.checked ? 1 : 0,
                            },
                          })
                        }
                      />
                      {field.label}
                    </label>
                  ) : (
                    <>
                      <label className="field">
                        <span className="text-xs text-secondary">
                          {field.label}
                        </span>
                        <input
                          type="number"
                          disabled={Boolean(
                            field.allowUnlimited && form.unlimited[field.key],
                          )}
                          value={
                            field.allowUnlimited && form.unlimited[field.key]
                              ? UNLIMITED
                              : (form.limits[field.key] ?? 0)
                          }
                          onChange={(e) =>
                            setForm({
                              ...form,
                              limits: {
                                ...form.limits,
                                [field.key]: Number(e.target.value),
                              },
                            })
                          }
                        />
                      </label>
                      {field.allowUnlimited ? (
                        <label className="flex items-center gap-2 text-xs text-secondary">
                          <input
                            type="checkbox"
                            checked={Boolean(form.unlimited[field.key])}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                unlimited: {
                                  ...form.unlimited,
                                  [field.key]: e.target.checked,
                                },
                              })
                            }
                          />
                          Безлимит
                        </label>
                      ) : null}
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                className="btn"
                disabled={saving}
                onClick={() => void save()}
              >
                {saving ? "Сохранение…" : "Сохранить"}
              </button>
              {editing && editing.slug !== "free" ? (
                <button
                  type="button"
                  className="btn btn-ghost text-error"
                  disabled={saving}
                  onClick={() => void removePlan()}
                >
                  Удалить
                </button>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
