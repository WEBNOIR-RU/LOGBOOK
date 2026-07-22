import { useCallback, useEffect, useMemo, useState } from "react";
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
  /** Переход на главную рабочей области */
  onNavigateHome: () => void;
  /** Тариф пользователя — кнопка PRO только для Free */
  userPlan?: string;
  onUpgradePro?: () => void;
  /** Called after accepting a folder/company invite */
  onInviteAccepted?: () => void;
  /** Bump to refetch inbox (e.g. SSE notification.created) */
  notificationsRefreshKey?: number;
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
  if (kind === "share" || kind === "folder_invite_accepted") return "share";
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
  onNavigateHome,
  userPlan,
  onUpgradePro,
  onInviteAccepted,
  notificationsRefreshKey = 0,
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
    if (notificationsRefreshKey <= 0) return;
    void loadNotifications();
  }, [notificationsRefreshKey, loadNotifications]);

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
        className="sticky top-0 z-40 flex w-full shrink-0 items-center justify-between border-b border-border-muted bg-white/40 px-3 pt-[env(safe-area-inset-top,0px)] backdrop-blur-lg sm:px-4 min-h-[calc(3rem+env(safe-area-inset-top,0px))] lg:min-h-[calc(35px+env(safe-area-inset-top,0px))] min-[1920px]:min-h-[calc(2.5rem+env(safe-area-inset-top,0px))]"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1 leading-none lg:translate-y-[1px] min-[1920px]:translate-y-[1.5px]">
          <button
            type="button"
            onClick={onNavigateHome}
            className="truncate rounded-md px-0.5 py-0.5 text-[13px] font-bold tracking-[0.14em] text-primary transition-opacity hover:opacity-70 lg:text-[12px] min-[1920px]:text-[13px]"
            aria-label="На главную"
            title="На главную"
          >
            {"//LOGBOOK"}
          </button>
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
