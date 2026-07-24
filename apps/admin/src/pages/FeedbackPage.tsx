import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";

type ReactionRow = {
  id: number;
  value: string;
  created_at: string;
  user_id: number;
  user_email: string | null;
  message_id: number;
  message_preview: string;
  scope_type: string;
  scope_id: number;
  workspace_id: number;
};

type SurveyRow = {
  id: number;
  user_id: number;
  user_email: string | null;
  survey_key: string;
  answers: Record<string, unknown>;
  created_at: string;
};

type FeedbackPayload = {
  overview: {
    reactions_total: number;
    reactions_up: number;
    reactions_down: number;
    surveys_total: number;
  };
  reactions: ReactionRow[];
  surveys: SurveyRow[];
};

function formatWhen(value: string): string {
  try {
    return new Date(value).toLocaleString("ru-RU");
  } catch {
    return value;
  }
}

export function FeedbackPage() {
  const [data, setData] = useState<FeedbackPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await api<FeedbackPayload>("/feedback");
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось загрузить");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return <p className="text-secondary">Загрузка обратной связи…</p>;
  }

  if (error && !data) {
    return (
      <div className="space-y-3">
        <p className="text-rose-600">{error}</p>
        <button type="button" className="admin-btn" onClick={() => void load()}>
          Повторить
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary">Обратная связь</h1>
          <p className="mt-1 text-sm text-secondary">
            Реакции на ответы ИИ-чата и ответы на опрос продукта
          </p>
        </div>
        <button type="button" className="admin-btn" onClick={() => void load()}>
          Обновить
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Реакции", data.overview.reactions_total],
          ["👍", data.overview.reactions_up],
          ["👎", data.overview.reactions_down],
          ["Опросы", data.overview.surveys_total],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-xl border border-border bg-white/80 px-4 py-3"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-secondary">
              {label}
            </p>
            <p className="mt-1 text-2xl font-bold text-primary">{value}</p>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-primary">Реакции на ответы ИИ</h2>
        {data.reactions.length === 0 ? (
          <p className="text-sm text-secondary">Пока нет реакций.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-white/80">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-secondary">
                <tr>
                  <th className="px-3 py-2">Когда</th>
                  <th className="px-3 py-2">Реакция</th>
                  <th className="px-3 py-2">Пользователь</th>
                  <th className="px-3 py-2">Контекст</th>
                  <th className="px-3 py-2">Ответ</th>
                </tr>
              </thead>
              <tbody>
                {data.reactions.map((row) => (
                  <tr key={row.id} className="border-b border-border/70 align-top">
                    <td className="whitespace-nowrap px-3 py-2 text-secondary">
                      {formatWhen(row.created_at)}
                    </td>
                    <td className="px-3 py-2 font-semibold">
                      {row.value === "up" ? "👍" : "👎"}
                    </td>
                    <td className="px-3 py-2">
                      {row.user_email ?? `#${row.user_id}`}
                    </td>
                    <td className="px-3 py-2 text-secondary">
                      {row.scope_type}:{row.scope_id}
                    </td>
                    <td className="max-w-md px-3 py-2 text-secondary">
                      {row.message_preview}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-primary">Опросы продукта</h2>
        {data.surveys.length === 0 ? (
          <p className="text-sm text-secondary">Пока нет ответов на опрос.</p>
        ) : (
          <div className="space-y-3">
            {data.surveys.map((row) => (
              <article
                key={row.id}
                className="rounded-xl border border-border bg-white/80 px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <p className="font-semibold text-primary">
                    {row.user_email ?? `user #${row.user_id}`}
                  </p>
                  <p className="text-secondary">{formatWhen(row.created_at)}</p>
                </div>
                <p className="mt-1 text-xs text-secondary">{row.survey_key}</p>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  {JSON.stringify(row.answers, null, 2)}
                </pre>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
