import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import type { LinkedAccount, LinkedProvider, User } from "../../types";
import {
  PROFILE_TABS,
  type ProfileTab,
} from "../../lib/routes";
import { Icon } from "../ui/Icon";
import { Toast } from "../ui/Toast";

type PlanId = "FREE" | "PRO" | "BUSINESS";

const TAB_LABELS: Record<ProfileTab, string> = {
  info: "Информация",
  security: "Безопасность и вход",
  company: "Моя компания",
  plans: "Тарифы",
  history: "История",
};

const TABS = PROFILE_TABS.map((id) => ({
  id,
  label: TAB_LABELS[id],
}));

/** Провайдеры входа, доступные в РФ (без заблокированных сервисов) */
const LINK_PROVIDERS: {
  id: LinkedProvider;
  title: string;
  icon: string;
  accent: string;
  sampleHandle: string;
}[] = [
  {
    id: "telegram",
    title: "Telegram",
    icon: "telegram",
    accent: "bg-[#229ED9]/15 text-[#1a8bc4]",
    sampleHandle: "@user",
  },
  {
    id: "vk",
    title: "ВКонтакте",
    icon: "people",
    accent: "bg-[#0077FF]/15 text-[#0066dd]",
    sampleHandle: "id000000",
  },
  {
    id: "yandex",
    title: "Яндекс",
    icon: "search",
    accent: "bg-[#FC3F1D]/15 text-[#d93418]",
    sampleHandle: "user@yandex.ru",
  },
  {
    id: "mailru",
    title: "Mail.ru",
    icon: "envelope",
    accent: "bg-[#005FF9]/15 text-[#0050d4]",
    sampleHandle: "user@mail.ru",
  },
  {
    id: "max",
    title: "MAX",
    icon: "chat",
    accent: "bg-[#6C5CE7]/15 text-[#5a4bd1]",
    sampleHandle: "+7 ··· ··· ·· ··",
  },
];

const PLANS: {
  id: PlanId;
  title: string;
  storage: string;
  objects: string;
  description: string;
}[] = [
  {
    id: "FREE",
    title: "Free",
    storage: "5 ГБ",
    objects: "1 000 объектов",
    description: "Базовый архив для личного использования",
  },
  {
    id: "PRO",
    title: "Pro",
    storage: "50 ГБ",
    objects: "10 000 объектов",
    description: "Расширенные возможности архива",
  },
  {
    id: "BUSINESS",
    title: "Business",
    storage: "200 ГБ",
    objects: "Безлимит объектов",
    description: "Для команд и корпоративных пространств",
  },
];

interface ProfileViewProps {
  user: User;
  activeTab: ProfileTab;
  sharedFolderCount?: number;
  onOpenSharedFolders?: () => void;
  onOpenCompany?: () => void;
}

function userInitials(name: string) {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function normalizePlan(plan: string): PlanId {
  const value = plan.toUpperCase();
  if (value === "FREE" || value === "PRO" || value === "BUSINESS") {
    return value;
  }
  return "PRO";
}

interface ProfileRowProps {
  icon: string;
  title: string;
  subtitle: string;
  actionLabel: string;
  onAction?: () => void;
  actionTone?: "default" | "danger" | "primary";
}

function ProfileRow({
  icon,
  title,
  subtitle,
  actionLabel,
  onAction,
  actionTone = "default",
}: ProfileRowProps) {
  return (
    <div className="flex items-center gap-3 border-b border-border-muted py-3.5 last:border-b-0">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gemini-bg text-gemini-muted">
        <Icon name={icon} className="text-[16px]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-bold text-on-surface">{title}</p>
        <p className="truncate text-[12px] text-on-surface-variant opacity-60">
          {subtitle}
        </p>
      </div>
      <button
        type="button"
        onClick={onAction}
        className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold transition-colors ${
          actionTone === "danger"
            ? "bg-error-container/50 text-on-error-container hover:bg-error-container/80"
            : actionTone === "primary"
              ? "bg-primary text-on-primary hover:opacity-90"
              : "bg-surface-container text-on-surface hover:bg-surface-container-high"
        }`}
      >
        {actionLabel}
      </button>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-1">
      <h3 className="text-[14px] font-bold text-on-surface">{title}</h3>
      <div className="rounded-2xl border border-border-muted bg-white/70 px-3">
        {children}
      </div>
    </section>
  );
}

function InfoTab({
  user,
  linkedAccounts,
  onUnlink,
  onLink,
  onToast,
}: {
  user: User;
  linkedAccounts: LinkedAccount[];
  onUnlink: (provider: LinkedProvider) => void;
  onLink: (provider: LinkedProvider) => void;
  onToast: (message: string) => void;
}) {
  const linkedByProvider = useMemo(() => {
    const map = new Map<LinkedProvider, LinkedAccount>();
    for (const account of linkedAccounts) {
      map.set(account.provider, account);
    }
    return map;
  }, [linkedAccounts]);

  return (
    <div className="space-y-6">
      <Section title="Управление">
        <ProfileRow
          icon="person"
          title="Личные данные"
          subtitle={user.fullName}
          actionLabel="Изменить"
        />
        <ProfileRow
          icon="person_badge"
          title="Логин аккаунта"
          subtitle={user.login}
          actionLabel="Изменить"
        />
        <ProfileRow
          icon="envelope"
          title="Электронная почта"
          subtitle={user.email}
          actionLabel="Изменить"
        />
      </Section>

      <Section title="Привязанные аккаунты">
        <p className="px-1 pb-2 pt-3 text-[12px] text-on-surface-variant opacity-60">
          Telegram, ВКонтакте и другие сервисы, доступные в РФ
        </p>
        {LINK_PROVIDERS.map((provider) => {
          const linked = linkedByProvider.get(provider.id);
          return (
            <div
              key={provider.id}
              className="flex items-center gap-3 border-b border-border-muted py-3.5 last:border-b-0"
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${provider.accent}`}
              >
                <Icon name={provider.icon} className="text-[16px]" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-on-surface">
                  {provider.title}
                </p>
                <p className="truncate text-[12px] text-on-surface-variant opacity-60">
                  {linked ? linked.handle : "Не привязан"}
                </p>
              </div>
              {linked ? (
                <button
                  type="button"
                  onClick={() => onUnlink(provider.id)}
                  className="shrink-0 rounded-full bg-error-container/50 px-3.5 py-1.5 text-[11px] font-bold text-on-error-container transition-colors hover:bg-error-container/80"
                >
                  Отвязать
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onLink(provider.id)}
                  className="shrink-0 rounded-full bg-surface-container px-3.5 py-1.5 text-[11px] font-bold text-on-surface transition-colors hover:bg-surface-container-high"
                >
                  Привязать
                </button>
              )}
            </div>
          );
        })}
      </Section>

      <Section title="Уведомления">
        <ProfileRow
          icon="envelope"
          title="Email-уведомления"
          subtitle="Сводка и важные события"
          actionLabel="Настроить"
          onAction={() => onToast("Настройки уведомлений скоро будут доступны")}
        />
        <ProfileRow
          icon="notifications"
          title="Уведомления в приложении"
          subtitle="Включены"
          actionLabel="Изменить"
          onAction={() => onToast("Настройки уведомлений скоро будут доступны")}
        />
      </Section>
    </div>
  );
}

function PlansTab({
  plan,
  onChangePlan,
  onToast,
}: {
  plan: PlanId;
  onChangePlan: (plan: PlanId) => void;
  onToast: (message: string) => void;
}) {
  const currentPlan = PLANS.find((item) => item.id === plan) ?? PLANS[1];

  return (
    <div className="space-y-6">
      <Section title="Текущий план">
        <ProfileRow
          icon="speedometer"
          title="Хранилище"
          subtitle={`12.4 ГБ из ${currentPlan.storage}`}
          actionLabel="Подробнее"
        />
        <ProfileRow
          icon="note_add"
          title="Документы"
          subtitle={`План ${currentPlan.title}: ${currentPlan.objects}`}
          actionLabel="Подробнее"
        />
        <ProfileRow
          icon="speedometer"
          title="Активный тариф"
          subtitle={`${currentPlan.title} · ${currentPlan.description}`}
          actionLabel="Текущий"
          actionTone="primary"
        />
      </Section>

      <Section title="Доступные тарифы">
        <div className="space-y-2 py-3">
          {PLANS.map((item) => {
            const isActive = item.id === plan;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isActive) return;
                  onChangePlan(item.id);
                  onToast(`Тариф изменён на ${item.title}`);
                }}
                className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                  isActive
                    ? "border-blue-300 bg-blue-50"
                    : "border-border-muted bg-white hover:bg-gray-50"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-on-surface">
                    {item.title}
                    {isActive ? (
                      <span className="ml-2 text-[11px] font-bold text-blue-600">
                        текущий
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-[12px] text-on-surface-variant opacity-60">
                    {item.description}
                  </p>
                  <p className="mt-1 text-[11px] text-gemini-muted">
                    {item.storage} · {item.objects}
                  </p>
                </div>
                {!isActive && (
                  <span className="shrink-0 rounded-full bg-surface-container px-3 py-1 text-[11px] font-bold">
                    Выбрать
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function SecurityTab({ user }: { user: User }) {
  return (
    <div className="space-y-6">
      <Section title="Безопасность">
        <ProfileRow
          icon="shield"
          title="Пароль"
          subtitle="Последнее изменение — 12 дней назад"
          actionLabel="Изменить"
        />
        <ProfileRow
          icon="check_circle"
          title="Двухфакторная аутентификация"
          subtitle="Не подключена"
          actionLabel="Включить"
        />
        <ProfileRow
          icon="history"
          title="Активные сессии"
          subtitle={`Вход как ${user.login}`}
          actionLabel="Смотреть"
        />
      </Section>
    </div>
  );
}

function CompanyTab({
  sharedFolderCount = 0,
  onOpenSharedFolders,
  onOpenCompany,
}: {
  sharedFolderCount?: number;
  onOpenSharedFolders?: () => void;
  onOpenCompany?: () => void;
}) {
  const sharedLabel =
    sharedFolderCount === 0
      ? "Нет общих папок в рабочей области"
      : sharedFolderCount === 1
        ? "1 общая папка в рабочей области"
        : sharedFolderCount < 5
          ? `${sharedFolderCount} общие папки в рабочей области`
          : `${sharedFolderCount} общих папок в рабочей области`;

  return (
    <div className="space-y-6">
      <Section title="Моя компания">
        <ProfileRow
          icon="domain"
          title="Название компании"
          subtitle="Neural Archive Ltd."
          actionLabel="Открыть"
          onAction={onOpenCompany}
        />
        <ProfileRow
          icon="people"
          title="Сотрудники"
          subtitle="Участники корпоративного пространства"
          actionLabel="Управлять"
          onAction={onOpenCompany}
        />
        <ProfileRow
          icon="person"
          title="Приглашения"
          subtitle="1 приглашение ожидает ответа"
          actionLabel="Открыть"
          onAction={onOpenCompany}
        />
        <ProfileRow
          icon="folder"
          title="Общие папки"
          subtitle={sharedLabel}
          actionLabel="Открыть"
          onAction={onOpenSharedFolders}
          actionTone="primary"
        />
      </Section>
    </div>
  );
}

function HistoryTab() {
  return (
    <div className="space-y-6">
      <Section title="История действий">
        <ProfileRow
          icon="history"
          title="Вход в систему"
          subtitle="Сегодня, 14:22 · Chrome / Windows"
          actionLabel="Подробнее"
        />
        <ProfileRow
          icon="folder"
          title="Создана папка"
          subtitle="Вчера, 18:05 · Sprint Records"
          actionLabel="Открыть"
        />
        <ProfileRow
          icon="upload"
          title="Загружен файл"
          subtitle="17 Июл · Протокол встречи"
          actionLabel="Открыть"
        />
      </Section>
    </div>
  );
}

export function ProfileView({
  user,
  activeTab,
  sharedFolderCount = 0,
  onOpenSharedFolders,
  onOpenCompany,
}: ProfileViewProps) {
  const navigate = useNavigate();
  const [linkedAccounts, setLinkedAccounts] = useState(user.linkedAccounts);
  const [plan, setPlan] = useState<PlanId>(() => normalizePlan(user.plan));
  const [toast, setToast] = useState<string | null>(null);

  const initials = useMemo(
    () => userInitials(user.fullName || user.name),
    [user.fullName, user.name],
  );

  const handleUnlink = (provider: LinkedProvider) => {
    const meta = LINK_PROVIDERS.find((item) => item.id === provider);
    setLinkedAccounts((current) =>
      current.filter((item) => item.provider !== provider),
    );
    setToast(`${meta?.title ?? "Аккаунт"} отвязан`);
  };

  const handleLink = (provider: LinkedProvider) => {
    const meta = LINK_PROVIDERS.find((item) => item.id === provider);
    if (!meta) return;

    setLinkedAccounts((current) => {
      if (current.some((item) => item.provider === provider)) return current;
      return [
        ...current,
        {
          id: `linked-${provider}`,
          provider,
          handle: meta.sampleHandle,
        },
      ];
    });
    setToast(`${meta.title} привязан`);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div className="custom-scrollbar relative h-full w-[72%] overflow-y-auto p-6 min-[1800px]:w-[68%]">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            className="group relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-purple-500 to-indigo-500 text-white shadow-sm"
            title="Изменить фото"
            aria-label="Изменить фото профиля"
          >
            <span className="text-lg font-bold">{initials}</span>
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
              <Icon name="camera" className="text-[18px] text-white" />
            </span>
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold text-on-surface">
              {user.fullName}
            </h2>
            <p className="truncate text-[13px] text-on-surface-variant opacity-60">
              {user.email}
            </p>
          </div>
        </div>

        <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-border-muted">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(`/profile/${tab.id}`)}
                className={`shrink-0 border-b-2 px-3 py-2.5 text-[12px] font-bold transition-colors ${
                  isActive
                    ? "border-primary text-primary"
                    : "border-transparent text-on-surface-variant opacity-50 hover:opacity-80"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === "info" && (
          <InfoTab
            user={user}
            linkedAccounts={linkedAccounts}
            onUnlink={handleUnlink}
            onLink={handleLink}
            onToast={setToast}
          />
        )}
        {activeTab === "security" && <SecurityTab user={user} />}
        {activeTab === "company" && (
          <CompanyTab
            sharedFolderCount={sharedFolderCount}
            onOpenSharedFolders={onOpenSharedFolders}
            onOpenCompany={onOpenCompany}
          />
        )}
        {activeTab === "plans" && (
          <PlansTab plan={plan} onChangePlan={setPlan} onToast={setToast} />
        )}
        {activeTab === "history" && <HistoryTab />}
      </div>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
