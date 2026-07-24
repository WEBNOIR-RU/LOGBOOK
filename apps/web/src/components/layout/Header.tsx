import { useCallback, useEffect, useMemo, useState } from "react";
import {
  acceptNotification,
  declineNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../lib/api";
import { mapApiNotification } from "../../lib/notificationMap";
import { NotificationToast } from "../ui/NotificationToast";
import { Icon } from "../ui/Icon";
import {
  NotificationsPanel,
  type AppNotification,
} from "./NotificationsPanel";

export interface NotificationRealtimeEvent {
  seq: number;
  notificationId: number;
}

interface HeaderProps {
  /** Переход на главную рабочей области */
  onNavigateHome: () => void;
  /** Тариф пользователя — кнопка PRO только для Free */
  userPlan?: string;
  onUpgradePro?: () => void;
  /** Called after accepting a folder/company invite */
  onInviteAccepted?: () => void;
  /** SSE push: refetch inbox and show popup toast */
  notificationEvent?: NotificationRealtimeEvent;
}

function isFreePlan(plan: string | undefined): boolean {
  return (plan ?? "").trim().toUpperCase() === "FREE";
}

export function Header({
  onNavigateHome,
  userPlan,
  onUpgradePro,
  onInviteAccepted,
  notificationEvent,
}: HeaderProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [popupNotification, setPopupNotification] =
    useState<AppNotification | null>(null);

  const loadNotifications = useCallback(async (highlightId?: number) => {
    try {
      const rows = await fetchNotifications();
      const mapped = rows.map(mapApiNotification);
      setNotifications(mapped);
      if (highlightId != null && highlightId > 0) {
        const incoming = mapped.find((item) => item.id === String(highlightId));
        if (incoming) setPopupNotification(incoming);
      }
    } catch {
      setNotifications([]);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!notificationEvent || notificationEvent.seq <= 0) return;
    void loadNotifications(notificationEvent.notificationId);
  }, [notificationEvent, loadNotifications]);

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
              item.id === notification.id ? mapApiNotification(updated) : item,
            ),
          );
          onInviteAccepted?.();
        } else {
          const updated = await markNotificationRead(id);
          setNotifications((current) =>
            current.map((item) =>
              item.id === notification.id ? mapApiNotification(updated) : item,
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
            item.id === notification.id ? mapApiNotification(updated) : item,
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
              <span className="absolute -top-0.5 right-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#2563eb] px-1 text-[10px] font-bold leading-none text-white shadow-[0_1px_4px_rgba(37,99,235,0.45)] lg:-top-1 lg:right-0">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {popupNotification ? (
        <NotificationToast
          notification={popupNotification}
          onOpen={() => setNotificationsOpen(true)}
          onClose={() => setPopupNotification(null)}
        />
      ) : null}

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
