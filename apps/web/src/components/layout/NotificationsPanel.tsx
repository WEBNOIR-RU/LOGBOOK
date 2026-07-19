import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../ui/Icon";

export type NotificationKind =
  | "update"
  | "news"
  | "invite"
  | "share"
  | "system";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  timeLabel: string;
  unread?: boolean;
  actionLabel?: string;
}

const KIND_META: Record<
  NotificationKind,
  { icon: string; accent: string; label: string }
> = {
  update: {
    icon: "sparkles",
    accent: "bg-blue-50 text-blue-600",
    label: "Обновление",
  },
  news: {
    icon: "newspaper",
    accent: "bg-amber-50 text-amber-700",
    label: "Новости",
  },
  invite: {
    icon: "person_add",
    accent: "bg-emerald-50 text-emerald-700",
    label: "Приглашение",
  },
  share: {
    icon: "share",
    accent: "bg-sky-50 text-sky-700",
    label: "Доступ",
  },
  system: {
    icon: "megaphone",
    accent: "bg-slate-100 text-slate-700",
    label: "Система",
  },
};

export const MOCK_NOTIFICATIONS: AppNotification[] = [
  {
    id: "n-invite-1",
    kind: "invite",
    title: "Анна Кузнецова пригласила вас",
    body: "Вас добавили в папку «Design Sync». Откройте приглашение, чтобы принять доступ.",
    timeLabel: "только что",
    unread: true,
    actionLabel: "Принять",
  },
  {
    id: "n-share-1",
    kind: "share",
    title: "Новый доступ к папке",
    body: "Игорь Соколов поделился с вами папкой «Sprint Records».",
    timeLabel: "12 мин",
    unread: true,
    actionLabel: "Открыть",
  },
  {
    id: "n-update-1",
    kind: "update",
    title: "Обновление ЛОГБУК",
    body: "Появились общие папки, раздел «Компания» и опрос в поддержке. Загляните в новые возможности.",
    timeLabel: "сегодня",
    unread: true,
  },
  {
    id: "n-news-1",
    kind: "news",
    title: "Что нового в продукте",
    body: "Теперь можно собрать папку, перетащив один файл на другой на главной.",
    timeLabel: "вчера",
  },
  {
    id: "n-invite-2",
    kind: "invite",
    title: "Приглашение в компанию",
    body: "Neural Archive Ltd. предлагает присоединиться к корпоративному пространству.",
    timeLabel: "2 дня",
    actionLabel: "Рассмотреть",
  },
  {
    id: "n-system-1",
    kind: "system",
    title: "Напоминание о тарифе",
    body: "На тарифе Pro осталось 72 ГБ свободного места в хранилище.",
    timeLabel: "3 дня",
  },
];

interface NotificationsPanelProps {
  open: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onAction?: (notification: AppNotification) => void;
  onMarkAllRead?: () => void;
}

export function NotificationsPanel({
  open,
  notifications,
  onClose,
  onAction,
  onMarkAllRead,
}: NotificationsPanelProps) {
  const titleId = useId();
  const [isMounted, setIsMounted] = useState(open);
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (open) {
      setIsMounted(true);
      const frame = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setIsActive(true));
      });
      return () => window.cancelAnimationFrame(frame);
    }

    setIsActive(false);
    const timer = window.setTimeout(() => setIsMounted(false), 280);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!isMounted) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isMounted, onClose]);

  if (!isMounted || typeof document === "undefined") return null;

  const unreadCount = notifications.filter((item) => item.unread).length;

  return createPortal(
    <div className="fixed inset-0 z-[210]" role="presentation">
      <button
        type="button"
        aria-label="Закрыть уведомления"
        className={`absolute inset-0 bg-gray-900/35 backdrop-blur-[2px] transition-opacity duration-300 ease-gemini ${
          isActive ? "opacity-100" : "opacity-0"
        }`}
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`absolute inset-x-0 bottom-0 flex max-h-[min(78vh,640px)] flex-col rounded-t-3xl border border-border-muted bg-white shadow-[0_-12px_40px_rgba(0,0,0,0.12)] transition-transform duration-300 ease-gemini ${
          isActive ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="h-1 w-10 rounded-full bg-black/10" aria-hidden="true" />
        </div>

        <div className="flex items-center justify-between gap-3 border-b border-border-muted px-5 pb-3 pt-1">
          <div>
            <h2 id={titleId} className="text-[16px] font-bold text-on-surface">
              Уведомления
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {unreadCount > 0 && onMarkAllRead && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="rounded-full px-2.5 py-1.5 text-[11px] font-bold text-[#2563eb] transition-colors hover:bg-[#eff6ff]"
              >
                Прочитать все
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container"
              aria-label="Закрыть"
            >
              <Icon name="close" className="text-[14px]" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-container text-on-surface-variant">
                <Icon name="notifications" className="text-[20px]" />
              </div>
              <p className="text-[13px] font-bold text-on-surface">Пока тихо</p>
              <p className="mt-1 max-w-xs text-[12px] text-on-surface-variant opacity-60">
                Здесь появятся приглашения в папки, новости и обновления продукта.
              </p>
            </div>
          ) : (
            <ul className="space-y-2 px-1 pb-1">
              {notifications.map((item) => {
                const meta = KIND_META[item.kind];
                return (
                  <li key={item.id}>
                    <div
                      className={`flex gap-3 rounded-2xl border border-black/[0.04] px-3 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_2px_8px_rgba(0,0,0,0.03)] transition-colors ${
                        item.unread
                          ? "bg-[#eff6ff]/80"
                          : "bg-white hover:bg-surface-panel"
                      }`}
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${meta.accent}`}
                      >
                        <Icon name={meta.icon} className="text-[16px]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="mb-0.5 flex items-center gap-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant opacity-50">
                                {meta.label}
                              </span>
                              {item.unread && (
                                <span className="h-1.5 w-1.5 rounded-full bg-[#2563eb]" />
                              )}
                            </div>
                            <p className="text-[13px] font-bold leading-snug text-on-surface">
                              {item.title}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] font-bold text-on-surface-variant opacity-45">
                            {item.timeLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-[12px] leading-relaxed text-on-surface-variant opacity-70">
                          {item.body}
                        </p>
                        {item.actionLabel && (
                          <button
                            type="button"
                            onClick={() => onAction?.(item)}
                            className="mt-2 rounded-full bg-[#2563eb] px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#1d4ed8]"
                          >
                            {item.actionLabel}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
