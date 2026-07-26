import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useNavigate } from "react-router-dom";
import type { LinkedAccount, LinkedProvider, User } from "../../types";
import {
  PROFILE_TABS,
  type ProfileTab,
} from "../../lib/routes";
import {
  deleteAvatar,
  fetchIdentities,
  resendEmailChange,
  startEmailChange,
  startTelegramLink,
  unlinkTelegramIdentity,
  unlinkVkIdentity,
  updateProfile,
  uploadAvatar,
  verifyEmailChange,
} from "../../lib/api";
import { mapMeToUser } from "../../lib/mapArchive";
import { canCreateTeamCompany } from "../../lib/plans";
import type { ApiTeamCompany } from "../../lib/api";
import { getAccessToken, logoutSession, startVkAuth } from "../../lib/auth";
import { TelegramLogo } from "../auth/TelegramLogo";
import { YandexIdIcon } from "../auth/YandexIdIcon";
import { VkLogo } from "../auth/VkLogo";
import { Icon } from "../ui/Icon";
import { Toast } from "../ui/Toast";
import { AvatarCropModal } from "../profile/AvatarCropModal";
import { EditEmailModal } from "../profile/EditEmailModal";
import { EditPersonalDataModal } from "../profile/EditPersonalDataModal";
import { ActiveSessionsSection } from "../profile/ActiveSessionsSection";
import { usePushNotificationControls } from "../../hooks/usePushNotifications";

const TAB_EASE = [0.22, 1, 0.36, 1] as const;
type PlanId = "FREE" | "START" | "PROFI";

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
  priceLabel: string;
  priceRubMonth: number;
  audioHours: number;
  /** null = без ограничений */
  protocolsPerFolder: number | null;
  questionsPerMeeting: number;
  questionsPerFolder: number;
  description: string;
}[] = [
  {
    id: "FREE",
    title: "Free",
    priceLabel: "0 ₽",
    priceRubMonth: 0,
    audioHours: 2,
    protocolsPerFolder: 3,
    questionsPerMeeting: 5,
    questionsPerFolder: 3,
    description: "Базовый тариф для знакомства с сервисом",
  },
  {
    id: "START",
    title: "Старт",
    priceLabel: "990 ₽/мес",
    priceRubMonth: 990,
    audioHours: 10,
    protocolsPerFolder: 5,
    questionsPerMeeting: 30,
    questionsPerFolder: 10,
    description: "Для регулярных встреч и отчётов",
  },
  {
    id: "PROFI",
    title: "Профи",
    priceLabel: "2 990 ₽/мес",
    priceRubMonth: 2990,
    audioHours: 30,
    protocolsPerFolder: null,
    questionsPerMeeting: 90,
    questionsPerFolder: 20,
    description: "Оплата только за часы аудио, без лимита файлов в папках",
  },
];

const PLAN_FEATURES: {
  label: string;
  format: (plan: (typeof PLANS)[number]) => string;
}[] = [
  {
    label: "Часов аудио",
    format: (plan) => String(plan.audioHours),
  },
  {
    label: "Файлов в папке (макс.)",
    format: (plan) =>
      plan.protocolsPerFolder == null
        ? "без ограничений"
        : String(plan.protocolsPerFolder),
  },
  {
    label: "Вопросов по встрече",
    format: (plan) => String(plan.questionsPerMeeting),
  },
  {
    label: "Вопросов по папке",
    format: (plan) => String(plan.questionsPerFolder),
  },
];

interface ProfileViewProps {
  user: User;
  activeTab: ProfileTab;
  sharedFolderCount?: number;
  teamCompany?: ApiTeamCompany | null;
  pendingCompanyInvites?: number;
  pendingIncomingInvite?: boolean;
  onOpenSharedFolders?: () => void;
  onOpenCompany?: () => void;
  onCreateCompany?: () => void;
  onUserUpdated?: (user: User) => void;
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
  if (value === "FREE" || value === "START" || value === "PROFI") {
    return value;
  }
  if (value === "PRO" || value === "OWNER") return "PROFI";
  if (value === "BUSINESS" || value.startsWith("PLAN-")) return "START";
  return "FREE";
}

interface ProfileRowProps {
  icon: string;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
  actionTone?: "default" | "danger" | "primary";
  readOnly?: boolean;
}

function ProfileRow({
  icon,
  title,
  subtitle,
  actionLabel = "Изменить",
  onAction,
  actionTone = "default",
  readOnly = false,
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
      {!readOnly && (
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
      )}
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
  onLogout,
  onEditPersonal,
  onEditEmail,
}: {
  user: User;
  linkedAccounts: LinkedAccount[];
  onUnlink: (provider: LinkedProvider) => void;
  onLink: (provider: LinkedProvider) => void;
  onToast: (message: string) => void;
  onLogout: () => void;
  onEditPersonal: () => void;
  onEditEmail: () => void;
}) {
  const linkedByProvider = useMemo(() => {
    const map = new Map<LinkedProvider, LinkedAccount>();
    for (const account of linkedAccounts) {
      map.set(account.provider, account);
    }
    return map;
  }, [linkedAccounts]);
  const push = usePushNotificationControls();

  const pushSubtitle = !push.supported
    ? "Не поддерживается в этом браузере"
    : push.enabled
      ? "Push на это устройство включён"
      : push.permission === "denied"
        ? "Разрешение заблокировано в системе"
        : "Получать уведомления даже при закрытом приложении";

  return (
    <div className="space-y-6">
      <Section title="Управление">
        <ProfileRow
          icon="person"
          title="Личные данные"
          subtitle={user.fullName}
          actionLabel="Изменить"
          onAction={onEditPersonal}
        />
        <ProfileRow
          icon="person_badge"
          title="Логин аккаунта"
          subtitle={user.login}
          readOnly
        />
        <ProfileRow
          icon="envelope"
          title="Электронная почта"
          subtitle={user.email}
          actionLabel="Изменить"
          onAction={onEditEmail}
        />
      </Section>

      <Section title="Привязанные аккаунты">
        {LINK_PROVIDERS.map((provider) => {
          const linked = linkedByProvider.get(provider.id);
          return (
            <div
              key={provider.id}
              className="flex items-center gap-3 border-b border-border-muted py-3.5 last:border-b-0"
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  provider.id === "vk" || provider.id === "telegram"
                    ? "bg-transparent"
                    : provider.accent
                }`}
              >
                {provider.id === "telegram" ? (
                  <TelegramLogo className="h-10 w-10" />
                ) : provider.id === "vk" ? (
                  <VkLogo className="h-10 w-10" />
                ) : provider.id === "yandex" ? (
                  <YandexIdIcon className="h-10 w-10" />
                ) : (
                  <Icon name={provider.icon} className="text-[16px]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-on-surface">
                  {provider.title}
                </p>
                <p className="truncate text-[12px] text-on-surface-variant opacity-60">
                  {linked
                    ? provider.id === "telegram"
                      ? `Привязан: ${linked.handle}`
                      : linked.handle
                    : "Не привязан"}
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
          title="Push-уведомления"
          subtitle={pushSubtitle}
          actionLabel={
            !push.supported
              ? undefined
              : push.busy
                ? "…"
                : push.enabled
                  ? "Отключить"
                  : "Включить"
          }
          onAction={
            !push.supported || push.busy
              ? undefined
              : () => {
                  void (async () => {
                    if (push.enabled) {
                      await push.disable();
                      onToast("Push-уведомления отключены");
                      return;
                    }
                    const ok = await push.enable();
                    onToast(
                      ok
                        ? "Push-уведомления включены"
                        : "Не удалось включить push-уведомления",
                    );
                  })();
                }
          }
        />
      </Section>

      <div className="pt-2">
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-error-container bg-error-container/40 px-4 py-3.5 text-[13px] font-bold text-on-error-container transition-colors hover:bg-error-container/70"
        >
          <Icon name="box_arrow_right" className="text-[16px]" />
          Выйти из аккаунта
        </button>
      </div>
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
  const currentPlan = PLANS.find((item) => item.id === plan) ?? PLANS[0];

  return (
    <div className="space-y-6">
      <Section title="Текущий тариф">
        <ProfileRow
          icon="speedometer"
          title={currentPlan.title}
          subtitle={`${currentPlan.priceLabel} · ${currentPlan.description}`}
          actionLabel="Текущий"
          actionTone="primary"
        />
        <ProfileRow
          icon="note_add"
          title="Лимиты месяца"
          subtitle={`${currentPlan.audioHours} ч аудио`}
          readOnly
        />
        <ProfileRow
          icon="chat"
          title="Вопросы"
          subtitle={`${currentPlan.questionsPerMeeting} / встречу · ${currentPlan.questionsPerFolder} / папку`}
          readOnly
        />
      </Section>

      <Section title="Выбрать тариф">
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
                    <span className="ml-2 text-[12px] font-bold text-on-surface-variant">
                      {item.priceLabel}
                    </span>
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
                    {item.audioHours} ч аудио ·{" "}
                    {item.questionsPerMeeting} вопросов / встречу
                    {item.protocolsPerFolder == null
                      ? " · файлы в папках без ограничений"
                      : ""}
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

      <Section title="Сравнение тарифов">
        <div className="overflow-x-auto py-3">
          <table className="w-full min-w-[28rem] border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-border-muted">
                <th className="px-2 py-2.5 font-bold text-on-surface">Тариф</th>
                {PLANS.map((item) => (
                  <th
                    key={item.id}
                    className={`px-2 py-2.5 text-center font-bold ${
                      item.id === plan ? "text-primary" : "text-on-surface"
                    }`}
                  >
                    {item.title}
                    {item.id === plan ? (
                      <span className="mt-0.5 block text-[10px] font-bold text-primary">
                        текущий
                      </span>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border-muted">
                <td className="px-2 py-2.5 text-on-surface-variant">Цена</td>
                {PLANS.map((item) => (
                  <td
                    key={item.id}
                    className="px-2 py-2.5 text-center font-bold text-on-surface"
                  >
                    {item.priceLabel}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-border-muted bg-surface-container/40">
                <td
                  colSpan={PLANS.length + 1}
                  className="px-2 py-2 text-[11px] font-bold uppercase tracking-wide text-on-surface-variant"
                >
                  Что включено
                </td>
              </tr>
              {PLAN_FEATURES.map((feature) => (
                <tr
                  key={feature.label}
                  className="border-b border-border-muted last:border-b-0"
                >
                  <td className="px-2 py-2.5 text-on-surface-variant">
                    {feature.label}
                  </td>
                  {PLANS.map((item) => (
                    <td
                      key={item.id}
                      className={`px-2 py-2.5 text-center font-medium ${
                        item.id === plan
                          ? "text-primary"
                          : "text-on-surface"
                      }`}
                    >
                      {feature.format(item)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function SecurityTab() {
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
      </Section>

      <ActiveSessionsSection />
    </div>
  );
}

function CompanyTab({
  userPlan,
  teamCompany,
  pendingCompanyInvites = 0,
  pendingIncomingInvite = false,
  sharedFolderCount = 0,
  onOpenSharedFolders,
  onOpenCompany,
  onCreateCompany,
}: {
  userPlan: string;
  teamCompany?: ApiTeamCompany | null;
  pendingCompanyInvites?: number;
  pendingIncomingInvite?: boolean;
  sharedFolderCount?: number;
  onOpenSharedFolders?: () => void;
  onOpenCompany?: () => void;
  onCreateCompany?: () => void;
}) {
  const canCreate = canCreateTeamCompany(userPlan);
  const hasTeamCompany = teamCompany != null;

  const sharedLabel =
    sharedFolderCount === 0
      ? "Нет общих папок в рабочей области"
      : sharedFolderCount === 1
        ? "1 общая папка в рабочей области"
        : sharedFolderCount < 5
          ? `${sharedFolderCount} общие папки в рабочей области`
          : `${sharedFolderCount} общих папок в рабочей области`;

  const inviteSubtitle =
    pendingCompanyInvites === 0
      ? pendingIncomingInvite
        ? "Есть входящее приглашение"
        : "Нет исходящих приглашений"
      : pendingCompanyInvites === 1
        ? "1 приглашение ожидает ответа"
        : `${pendingCompanyInvites} приглашений ожидают ответа`;

  return (
    <div className="space-y-6">
      {!hasTeamCompany && !canCreate && (
        <section className="rounded-2xl border border-border-muted bg-white/70 px-4 py-4">
          <p className="text-[13px] font-bold text-on-surface">
            Создание компании недоступно
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-on-surface-variant opacity-70">
            На вашем тарифе можно только присоединиться к компании по
            приглашению. Обновите тариф до Профи, чтобы создать свою компанию.
          </p>
        </section>
      )}

      {!hasTeamCompany && canCreate && (
        <section className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-4">
          <p className="text-[13px] font-bold text-on-surface">
            Компания ещё не создана
          </p>
          <p className="mt-1 text-[12px] text-on-surface-variant opacity-70">
            Создайте корпоративное пространство для команды и общих материалов.
          </p>
          <button
            type="button"
            onClick={onCreateCompany ?? onOpenCompany}
            className="mt-3 rounded-full bg-primary px-4 py-2 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90"
          >
            Создать компанию
          </button>
        </section>
      )}

      <Section title="Моя компания">
        <ProfileRow
          icon="domain"
          title="Название компании"
          subtitle={
            hasTeamCompany
              ? teamCompany.name
              : canCreate
                ? "Компания не создана"
                : "Доступно только по приглашению"
          }
          actionLabel={hasTeamCompany ? "Открыть" : canCreate ? "Создать" : undefined}
          onAction={
            hasTeamCompany
              ? onOpenCompany
              : canCreate
                ? (onCreateCompany ?? onOpenCompany)
                : undefined
          }
          readOnly={!hasTeamCompany && !canCreate}
        />
        <ProfileRow
          icon="people"
          title="Сотрудники"
          subtitle={
            hasTeamCompany
              ? `${teamCompany.member_count} в корпоративном пространстве`
              : "Участники появятся после создания или приглашения"
          }
          actionLabel={hasTeamCompany ? "Управлять" : undefined}
          onAction={hasTeamCompany ? onOpenCompany : undefined}
          readOnly={!hasTeamCompany}
        />
        <ProfileRow
          icon="person"
          title="Приглашения"
          subtitle={inviteSubtitle}
          actionLabel={hasTeamCompany || pendingIncomingInvite ? "Открыть" : undefined}
          onAction={onOpenCompany}
          readOnly={!hasTeamCompany && !pendingIncomingInvite}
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
  teamCompany = null,
  pendingCompanyInvites = 0,
  pendingIncomingInvite = false,
  onOpenSharedFolders,
  onOpenCompany,
  onCreateCompany,
  onUserUpdated,
}: ProfileViewProps) {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [linkedAccounts, setLinkedAccounts] = useState<LinkedAccount[]>([]);
  const [plan, setPlan] = useState<PlanId>(() => normalizePlan(user.plan));
  const [toast, setToast] = useState<string | null>(null);
  const [personalOpen, setPersonalOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [emailInfo, setEmailInfo] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  const initials = useMemo(
    () => userInitials(user.fullName || user.name),
    [user.fullName, user.name],
  );

  useEffect(() => {
    let cancelled = false;

    const loadIdentities = () => {
      void fetchIdentities()
        .then((rows) => {
          if (cancelled) return;
          setLinkedAccounts(
            rows.map((row) => ({
              id: `linked-${row.provider}-${row.id}`,
              provider: row.provider as LinkedProvider,
              handle: row.email || `id${row.provider_user_id}`,
            })),
          );
        })
        .catch(() => {
          if (!cancelled) setLinkedAccounts([]);
        });
    };

    loadIdentities();

    const onVisible = () => {
      if (document.visibilityState === "visible") loadIdentities();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const handleUnlink = (provider: LinkedProvider) => {
    const meta = LINK_PROVIDERS.find((item) => item.id === provider);
    if (provider === "vk") {
      void unlinkVkIdentity()
        .then(() => {
          setLinkedAccounts((current) =>
            current.filter((item) => item.provider !== provider),
          );
          setToast(`${meta?.title ?? "Аккаунт"} отвязан`);
        })
        .catch((err: unknown) => {
          setToast(
            err instanceof Error ? err.message : "Не удалось отвязать VK",
          );
        });
      return;
    }
    if (provider === "telegram") {
      void unlinkTelegramIdentity()
        .then(() => {
          setLinkedAccounts((current) =>
            current.filter((item) => item.provider !== provider),
          );
          setToast("Telegram отвязан");
        })
        .catch((err: unknown) => {
          setToast(
            err instanceof Error
              ? err.message
              : "Не удалось отвязать Telegram",
          );
        });
      return;
    }
    setToast(`${meta?.title ?? "Аккаунт"} скоро будет доступен для отвязки`);
  };

  const handleLink = (provider: LinkedProvider) => {
    const meta = LINK_PROVIDERS.find((item) => item.id === provider);
    if (!meta) return;

    if (provider === "vk") {
      void startVkAuth("link", getAccessToken())
        .then((url) => {
          window.location.assign(url);
        })
        .catch((err: unknown) => {
          setToast(
            err instanceof Error ? err.message : "Не удалось начать привязку VK",
          );
        });
      return;
    }

    if (provider === "telegram") {
      void startTelegramLink()
        .then((result) => {
          window.location.assign(result.deep_link);
        })
        .catch((err: unknown) => {
          setToast(
            err instanceof Error
              ? err.message
              : "Не удалось начать привязку Telegram",
          );
        });
      return;
    }

    setToast(`${meta.title} скоро будет доступен для привязки`);
  };

  const handleLogout = () => {
    void logoutSession();
  };

  const handleSavePersonal = async (payload: {
    name: string;
    surname: string;
  }) => {
    setModalError(null);
    setSaving(true);
    try {
      const me = await updateProfile(payload);
      onUserUpdated?.(mapMeToUser(me, user));
      setPersonalOpen(false);
      setToast("Личные данные обновлены");
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Не удалось сохранить");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAvatar = async (blob: Blob) => {
    setModalError(null);
    setSaving(true);
    try {
      const me = await uploadAvatar(blob);
      onUserUpdated?.(mapMeToUser(me, user));
      setAvatarOpen(false);
      setToast("Фото профиля обновлено");
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Не удалось загрузить фото",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAvatar = async () => {
    setModalError(null);
    setSaving(true);
    try {
      const me = await deleteAvatar();
      onUserUpdated?.(mapMeToUser(me, user));
      setAvatarOpen(false);
      setToast("Фото профиля удалено");
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Не удалось удалить фото",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRequestEmailCode = async (email: string) => {
    setModalError(null);
    setEmailInfo(null);
    setSaving(true);
    try {
      const result = await startEmailChange(email);
      setDevCode(result.dev_code ?? null);
      setEmailInfo(`Код отправлен на ${result.email}. Действует 15 минут.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Не удалось отправить код");
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleResendEmailCode = async (email: string) => {
    setModalError(null);
    setEmailInfo(null);
    setSaving(true);
    try {
      const result = await resendEmailChange(email);
      setDevCode(result.dev_code ?? null);
      setEmailInfo("Новый код отправлен. Действует 15 минут.");
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Не удалось отправить код");
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyEmail = async (email: string, code: string) => {
    setModalError(null);
    setSaving(true);
    try {
      const me = await verifyEmailChange(email, code);
      onUserUpdated?.(mapMeToUser(me, user));
      setEmailOpen(false);
      setDevCode(null);
      setToast("Email обновлён");
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Неверный код подтверждения",
      );
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div
      data-workspace-scroll
      className="custom-scrollbar relative h-full w-full overflow-y-auto px-4 py-4 md:p-6"
    >
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setAvatarOpen(true);
            }}
            className="group relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-purple-500 to-indigo-500 text-white shadow-sm"
            title="Изменить фото"
            aria-label="Изменить фото профиля"
          >
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-lg font-bold">{initials}</span>
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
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
                className={`shrink-0 border-b-2 px-3 py-2.5 text-[12px] font-bold tracking-[0.02em] transition-colors ${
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

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={
              reduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{
              duration: reduceMotion ? 0.01 : 0.28,
              ease: TAB_EASE,
            }}
          >
            {activeTab === "info" && (
              <InfoTab
                user={user}
                linkedAccounts={linkedAccounts}
                onUnlink={handleUnlink}
                onLink={handleLink}
                onToast={setToast}
                onLogout={handleLogout}
                onEditPersonal={() => {
                  setModalError(null);
                  setPersonalOpen(true);
                }}
                onEditEmail={() => {
                  setModalError(null);
                  setEmailInfo(null);
                  setDevCode(null);
                  setEmailOpen(true);
                }}
              />
            )}
            {activeTab === "security" && <SecurityTab />}
            {activeTab === "company" && (
              <CompanyTab
                userPlan={user.plan}
                teamCompany={teamCompany}
                pendingCompanyInvites={pendingCompanyInvites}
                pendingIncomingInvite={pendingIncomingInvite}
                sharedFolderCount={sharedFolderCount}
                onOpenSharedFolders={onOpenSharedFolders}
                onOpenCompany={onOpenCompany}
                onCreateCompany={onCreateCompany}
              />
            )}
            {activeTab === "plans" && (
              <PlansTab plan={plan} onChangePlan={setPlan} onToast={setToast} />
            )}
            {activeTab === "history" && <HistoryTab />}
          </motion.div>
        </AnimatePresence>
      </div>

      <EditPersonalDataModal
        open={personalOpen}
        user={user}
        saving={saving}
        error={modalError}
        onClose={() => {
          if (saving) return;
          setPersonalOpen(false);
          setModalError(null);
        }}
        onSave={(payload) => void handleSavePersonal(payload)}
      />

      <AvatarCropModal
        open={avatarOpen}
        saving={saving}
        error={modalError}
        hasAvatar={Boolean(user.avatarUrl)}
        onClose={() => {
          if (saving) return;
          setAvatarOpen(false);
          setModalError(null);
        }}
        onSave={(blob) => void handleSaveAvatar(blob)}
        onDelete={() => void handleDeleteAvatar()}
      />

      <EditEmailModal
        open={emailOpen}
        currentEmail={user.email}
        saving={saving}
        error={modalError}
        info={emailInfo}
        devCode={devCode}
        onClose={() => {
          if (saving) return;
          setEmailOpen(false);
          setModalError(null);
          setEmailInfo(null);
          setDevCode(null);
        }}
        onRequestCode={handleRequestEmailCode}
        onResendCode={handleResendEmailCode}
        onVerify={handleVerifyEmail}
      />

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
