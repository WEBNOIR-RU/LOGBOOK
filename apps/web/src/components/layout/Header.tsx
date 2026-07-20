import { useMemo, useState } from "react";
import type { Breadcrumb } from "../../types";
import { Icon } from "../ui/Icon";
import {
  MOCK_NOTIFICATIONS,
  NotificationsPanel,
  type AppNotification,
} from "./NotificationsPanel";

interface HeaderProps {
  breadcrumb: Breadcrumb;
  onNavigateRoot?: () => void;
  /** Показать ручку редактирования рядом с названием папки */
  onEditFolder?: () => void;
  /** Тариф пользователя — кнопка PRO только для Free */
  userPlan?: string;
  onUpgradePro?: () => void;
}

function isFreePlan(plan: string | undefined): boolean {
  return (plan ?? "").trim().toUpperCase() === "FREE";
}

export function Header({
  breadcrumb,
  onNavigateRoot,
  onEditFolder,
  userPlan,
  onUpgradePro,
}: HeaderProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] =
    useState<AppNotification[]>(MOCK_NOTIFICATIONS);

  const unreadCount = useMemo(
    () => notifications.filter((item) => item.unread).length,
    [notifications],
  );
  const showUpgradePro = isFreePlan(userPlan) && Boolean(onUpgradePro);

  const markAllRead = () => {
    setNotifications((current) =>
      current.map((item) => ({ ...item, unread: false })),
    );
  };

  const handleAction = (notification: AppNotification) => {
    setNotifications((current) =>
      current.map((item) =>
        item.id === notification.id ? { ...item, unread: false } : item,
      ),
    );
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
        onAction={handleAction}
        onMarkAllRead={markAllRead}
      />
    </>
  );
}
