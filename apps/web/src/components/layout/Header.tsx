import { useCallback, useEffect, useMemo, useState } from "react";
import type { Breadcrumb } from "../../types";
import {
  acceptNotification,
  declineNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type ApiNotification,
} from "../../lib/api";
import { Icon } from "../ui/Icon";
import {
  NotificationsPanel,
  type AppNotification,
  type NotificationKind,
} from "./NotificationsPanel";

interface HeaderProps {
  breadcrumb: Breadcrumb;
  onNavigateRoot?: () => void;
  /** Показать ручку редактирования рядом с названием папки */
  onEditFolder?: () => void;
  /** Показать ручку редактирования рядом с названием текущего файла */
  onEditCurrent?: () => void;
  /** Тариф пользователя — кнопка PRO только для Free */
  userPlan?: string;
  onUpgradePro?: () => void;
  /** Called after accepting a folder/company invite */
  onInviteAccepted?: () => void;
  onOpenMobilePanel?: () => void;
  showMobilePanelTrigger?: boolean;
  mobilePanelVariant?: "default" | "company" | "calendar" | "document";
}

function mobilePanelIcon(
  variant: HeaderProps["mobilePanelVariant"],
): string {
  switch (variant) {
    case "calendar":
      return "calendar_today";
    case "document":
      return "sparkles";
    case "company":
      return "domain";
    default:
      return "grid_view";
  }
}

function isFreePlan(plan: string | undefined): boolean {
  return (plan ?? "").trim().toUpperCase() === "FREE";
}

function formatRelativeTime(iso: string): string {
  const created = new Date(iso).getTime();
  if (Number.isNaN(created)) return "";
  const diffMs = Date.now() - created;
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "только что";
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "вчера";
  if (days < 7) return `${days} дн`;
  return new Date(iso).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
  });
}

function mapApiKind(kind: ApiNotification["kind"]): NotificationKind {
  if (kind === "folder_invite" || kind === "company_invite") return "invite";
  if (kind === "share") return "share";
  if (kind === "update") return "update";
  if (kind === "news") return "news";
  return "system";
}

function mapNotification(row: ApiNotification): AppNotification {
  const canRespond =
    (row.kind === "folder_invite" || row.kind === "company_invite") &&
    row.invite_status === "pending";
  return {
    id: String(row.id),
    kind: mapApiKind(row.kind),
    title: row.title,
    body: row.body,
    timeLabel: formatRelativeTime(row.created_at),
    unread: !row.is_read,
    canRespond,
    actionLabel: canRespond ? "Принять" : undefined,
    declineLabel: canRespond ? "Отклонить" : undefined,
  };
}

export function Header({
  breadcrumb,
  onNavigateRoot,
  onEditFolder,
  onEditCurrent,
  userPlan,
  onUpgradePro,
  onInviteAccepted,
  onOpenMobilePanel,
  showMobilePanelTrigger = false,
  mobilePanelVariant = "default",
}: HeaderProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const rows = await fetchNotifications();
      setNotifications(rows.map(mapNotification));
    } catch {
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!notificationsOpen) return;
    void loadNotifications();
  }, [notificationsOpen, loadNotifications]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => item.unread).length,
    [notifications],
  );
  const showUpgradePro = isFreePlan(userPlan) && Boolean(onUpgradePro);

  const markAllRead = () => {
    setNotifications((current) =>
      current.map((item) => ({ ...item, unread: false })),
    );
    void markAllNotificationsRead().catch(() => {
      void loadNotifications();
    });
  };

  const handleAccept = (notification: AppNotification) => {
    if (busyId) return;
    const id = Number(notification.id);
    if (!Number.isFinite(id)) return;
    setBusyId(notification.id);
    void (async () => {
      try {
        if (notification.canRespond) {
          const updated = await acceptNotification(id);
          setNotifications((current) =>
            current.map((item) =>
              item.id === notification.id ? mapNotification(updated) : item,
            ),
          );
          onInviteAccepted?.();
        } else {
          const updated = await markNotificationRead(id);
          setNotifications((current) =>
            current.map((item) =>
              item.id === notification.id ? mapNotification(updated) : item,
            ),
          );
        }
      } catch {
        void loadNotifications();
      } finally {
        setBusyId(null);
      }
    })();
  };

  const handleDecline = (notification: AppNotification) => {
    if (busyId || !notification.canRespond) return;
    const id = Number(notification.id);
    if (!Number.isFinite(id)) return;
    setBusyId(notification.id);
    void (async () => {
      try {
        const updated = await declineNotification(id);
        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id ? mapNotification(updated) : item,
          ),
        );
      } catch {
        void loadNotifications();
      } finally {
        setBusyId(null);
      }
    })();
  };

  return (
    <>
      <header
        className="safe-top sticky top-0 z-40 flex h-12 w-full shrink-0 items-center justify-between border-b border-border-muted bg-white/40 px-3 backdrop-blur-lg sm:px-4 lg:h-[35px] min-[1920px]:h-10"
        style={{ paddingTop: "max(0px, env(safe-area-inset-top))" }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1 leading-none lg:translate-y-[1px] min-[1920px]:translate-y-[1.5px]">
          {onNavigateRoot && (
            <button
              type="button"
              onClick={onNavigateRoot}
              className="touch-target flex shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-black/5 lg:hidden"
              aria-label="Назад"
            >
              <Icon name="arrow_back" className="text-[18px]" />
            </button>
          )}

          <div className="hidden min-w-0 translate-y-[1px] items-center gap-1.5 sm:flex min-[1920px]:translate-y-[1.5px]">
            <button
              type="button"
              onClick={onNavigateRoot}
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.14em] transition-all min-[1920px]:text-[12px] ${
                onNavigateRoot
                  ? "cursor-pointer text-on-surface-variant opacity-40 hover:text-primary hover:opacity-100"
                  : "text-on-surface-variant opacity-40"
              }`}
              title={onNavigateRoot ? "На главную" : undefined}
            >
              {breadcrumb.parent}
            </button>
            <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.14em] text-on-surface-variant opacity-30 min-[1920px]:text-[12px]">
              /
            </span>
            <span className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-primary min-[1920px]:text-[12px]">
              {breadcrumb.current}
            </span>
            {onEditCurrent && (
              <button
                type="button"
                onClick={onEditCurrent}
                className="touch-target ml-0.5 flex shrink-0 items-center justify-center rounded-md text-on-surface-variant opacity-45 transition-all hover:bg-black/5 hover:text-primary hover:opacity-100 lg:h-5 lg:w-5 lg:min-h-0 lg:min-w-0"
                aria-label="Редактировать название файла"
                title="Редактировать название файла"
              >
                <Icon
                  name="pencil"
                  className="text-[14px] min-[1920px]:text-[13px]"
                />
              </button>
            )}
            {onEditFolder && (
              <button
                type="button"
                onClick={onEditFolder}
                className="touch-target ml-0.5 flex shrink-0 items-center justify-center rounded-md text-on-surface-variant opacity-45 transition-all hover:bg-black/5 hover:text-primary hover:opacity-100 lg:h-5 lg:w-5 lg:min-h-0 lg:min-w-0"
                aria-label="Редактировать папку"
                title="Редактировать папку"
              >
                <Icon
                  name="pencil"
                  className="text-[14px] min-[1920px]:text-[13px]"
                />
              </button>
            )}
          </div>

          <span className="truncate text-[12px] font-bold uppercase tracking-[0.12em] text-primary sm:hidden">
            {breadcrumb.current}
          </span>
        </div>

        <div className="flex shrink-0 translate-y-[1px] items-center gap-0.5 min-[1920px]:translate-y-[1.5px] min-[1920px]:gap-2">
          {showUpgradePro && (
            <button
              type="button"
              onClick={onUpgradePro}
              className="hidden h-7 items-center gap-1 rounded-full bg-primary px-3 text-[10px] font-bold tracking-wide text-on-primary transition-opacity hover:opacity-90 sm:flex min-[1920px]:h-7 min-[1920px]:px-3 min-[1920px]:text-[10px]"
              title="Обновиться до Pro"
            >
              <Icon
                name="sparkles"
                className="text-[11px] min-[1920px]:text-[12px]"
              />
              <span className="hidden md:inline">Обновиться до PRO</span>
            </button>
          )}

          {showMobilePanelTrigger && onOpenMobilePanel && (
            <button
              type="button"
              onClick={onOpenMobilePanel}
              className="touch-target flex items-center justify-center gap-1 rounded-full border border-border-muted bg-white px-2.5 text-on-surface-variant transition-colors hover:bg-black/5 lg:hidden"
              aria-label="Открыть панель календаря и чата"
            >
              <Icon
                name={mobilePanelIcon(mobilePanelVariant)}
                className="text-[16px]"
              />
              <span className="text-[10px] font-bold">Панель</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="touch-target relative flex items-center justify-center rounded-full transition-colors hover:bg-black/5 lg:h-8 lg:w-8 lg:min-h-0 lg:min-w-0 min-[1920px]:h-9 min-[1920px]:w-9"
            aria-label={
              unreadCount > 0
                ? `Уведомления, ${unreadCount} непрочитанных`
                : "Уведомления"
            }
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
          >
            <Icon name="notifications" className="text-[18px] lg:text-[16px]" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-[#2563eb] lg:top-1.5 lg:right-1.5" />
            )}
          </button>
        </div>
      </header>

      <NotificationsPanel
        open={notificationsOpen}
        notifications={notifications}
        onClose={() => setNotificationsOpen(false)}
        onAction={handleAccept}
        onDecline={handleDecline}
        onMarkAllRead={markAllRead}
      />
    </>
  );
}
