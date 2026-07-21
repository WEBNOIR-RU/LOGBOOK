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
      <header className="sticky top-0 z-40 flex h-[35px] w-full shrink-0 items-center justify-between border-b border-border-muted bg-white/40 px-4 backdrop-blur-lg min-[1920px]:h-10">
        <div className="flex min-w-0 translate-y-[1px] items-center gap-1.5 leading-none min-[1920px]:translate-y-[1.5px]">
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
              className="ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-on-surface-variant opacity-45 transition-all hover:bg-black/5 hover:text-primary hover:opacity-100"
              aria-label="Редактировать название файла"
              title="Редактировать название файла"
            >
              <Icon
                name="pencil"
                className="text-[12px] min-[1920px]:text-[13px]"
              />
            </button>
          )}
          {onEditFolder && (
            <button
              type="button"
              onClick={onEditFolder}
              className="ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-on-surface-variant opacity-45 transition-all hover:bg-black/5 hover:text-primary hover:opacity-100"
              aria-label="Редактировать папку"
              title="Редактировать папку"
            >
              <Icon
                name="pencil"
                className="text-[12px] min-[1920px]:text-[13px]"
              />
            </button>
          )}
        </div>
        <div className="flex translate-y-[1px] items-center gap-1.5 min-[1920px]:translate-y-[1.5px] min-[1920px]:gap-2">
          {showUpgradePro && (
            <button
              type="button"
              onClick={onUpgradePro}
              className="flex h-6 items-center gap-1 rounded-full bg-primary px-2.5 text-[9px] font-bold tracking-wide text-on-primary transition-opacity hover:opacity-90 min-[1920px]:h-7 min-[1920px]:px-3 min-[1920px]:text-[10px]"
              title="Обновиться до Pro"
            >
              <Icon
                name="sparkles"
                className="text-[11px] min-[1920px]:text-[12px]"
              />
              <span>Обновиться до PRO</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="relative flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/5 min-[1920px]:h-9 min-[1920px]:w-9"
            aria-label={
              unreadCount > 0
                ? `Уведомления, ${unreadCount} непрочитанных`
                : "Уведомления"
            }
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
          >
            <Icon name="notifications" className="text-[16px]" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#2563eb]" />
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
