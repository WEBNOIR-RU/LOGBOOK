import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { acceptNotification, type ApiNotification } from "../../lib/api";
import { canCreateTeamCompany } from "../../lib/plans";
import { Icon } from "../ui/Icon";

interface CompanyEmptyViewProps {
  userPlan: string;
  pendingInvite?: ApiNotification | null;
  onCreated?: () => void;
  onCreateCompany: (payload: {
    name: string;
    description?: string;
    logoUrl?: string;
  }) => Promise<void>;
}

export function CompanyEmptyView({
  userPlan,
  pendingInvite,
  onCreated,
  onCreateCompany,
}: CompanyEmptyViewProps) {
  const navigate = useNavigate();
  const canCreate = canCreateTeamCompany(userPlan);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptingInvite, setAcceptingInvite] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError("Укажите название компании (минимум 2 символа)");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreateCompany({
        name: trimmedName,
        description: description.trim() || undefined,
        logoUrl: logoUrl.trim() || undefined,
      });
      onCreated?.();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Не удалось создать компанию",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptInvite = async () => {
    if (!pendingInvite) return;
    setAcceptingInvite(true);
    setError(null);
    try {
      await acceptNotification(pendingInvite.id);
      onCreated?.();
    } catch (inviteError) {
      setError(
        inviteError instanceof Error
          ? inviteError.message
          : "Не удалось принять приглашение",
      );
    } finally {
      setAcceptingInvite(false);
    }
  };

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden border-r border-blue-50 pt-[5px] pr-[5px] pb-0 pl-4 md:pb-4">
      <div className="min-h-0 flex-1 overflow-y-auto" data-workspace-scroll>
        <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center px-4 py-12">
          {pendingInvite && (
            <div className="mb-6 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-4">
              <p className="text-[13px] font-bold text-on-surface">
                {pendingInvite.title}
              </p>
              <p className="mt-1 text-[12px] text-on-surface-variant opacity-70">
                {pendingInvite.body}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={acceptingInvite}
                  onClick={() => void handleAcceptInvite()}
                  className="rounded-full bg-primary px-4 py-2 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  Принять приглашение
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/profile/info")}
                  className="rounded-full border border-border-muted px-4 py-2 text-[12px] font-bold text-on-surface-variant transition-colors hover:bg-surface-container"
                >
                  Открыть уведомления
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col items-center text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Icon name="domain" className="text-[28px]" />
            </div>
            <h1 className="mt-5 text-[1.35rem] font-bold tracking-tight text-on-surface">
              {canCreate ? "Создайте компанию" : "Корпоративное пространство"}
            </h1>
            <p className="mt-2 max-w-md text-[13px] leading-relaxed text-on-surface-variant opacity-70">
              {canCreate
                ? "Объедините команду в общем архиве: папки, файлы, календарь и сотрудники."
                : "Создание компаний временно недоступно — мы дорабатываем это решение. Вас могут добавить в существующую компанию по приглашению."}
            </p>
          </div>

          {canCreate ? (
            <form
              onSubmit={(event) => void handleSubmit(event)}
              className="mt-8 space-y-4 rounded-2xl border border-border-muted bg-white/80 p-5 shadow-sm"
            >
              <label className="block space-y-1.5 text-left">
                <span className="text-[12px] font-bold text-on-surface">
                  Название компании *
                </span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Neural Archive Ltd."
                  className="w-full rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] text-on-surface outline-none transition-colors focus:border-primary"
                  maxLength={255}
                  required
                />
              </label>

              <label className="block space-y-1.5 text-left">
                <span className="text-[12px] font-bold text-on-surface">
                  Описание
                </span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Кратко о компании и команде"
                  rows={3}
                  maxLength={2000}
                  className="w-full resize-none rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] text-on-surface outline-none transition-colors focus:border-primary"
                />
              </label>

              <label className="block space-y-1.5 text-left">
                <span className="text-[12px] font-bold text-on-surface">
                  Логотип (URL)
                </span>
                <input
                  value={logoUrl}
                  onChange={(event) => setLogoUrl(event.target.value)}
                  placeholder="https://… — скоро будет загрузка файла"
                  className="w-full rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] text-on-surface outline-none transition-colors focus:border-primary"
                  maxLength={1024}
                />
              </label>

              {error && (
                <p className="text-left text-[12px] text-red-600">{error}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-3 text-[13px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Icon name="add" className="text-[16px]" />
                {submitting ? "Создание…" : "Создать компанию"}
              </button>
            </form>
          ) : (
            <div className="mt-8 space-y-3">
              {!pendingInvite && (
                <p className="rounded-2xl border border-border-muted bg-white/70 px-4 py-3 text-[12px] text-on-surface-variant opacity-70">
                  Проверьте уведомления — если вас пригласили, приглашение
                  появится здесь или в шапке приложения.
                </p>
              )}
              <button
                type="button"
                onClick={() => navigate("/profile/plans")}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-3 text-[13px] font-bold text-on-primary transition-opacity hover:opacity-90"
              >
                Перейти к тарифам
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
