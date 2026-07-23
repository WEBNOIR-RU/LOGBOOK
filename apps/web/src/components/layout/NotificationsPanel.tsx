import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { useIsMobileViewport } from "../../hooks/useIsMobileViewport";
import { useScrollLock } from "../../hooks/useScrollLock";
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
  declineLabel?: string;
  canRespond?: boolean;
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

interface NotificationsPanelProps {
  open: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onAction?: (notification: AppNotification) => void;
  onDecline?: (notification: AppNotification) => void;
  onMarkAllRead?: () => void;
}

export function NotificationsPanel({
  open,
  notifications,
  onClose,
  onAction,
  onDecline,
  onMarkAllRead,
}: NotificationsPanelProps) {
  const titleId = useId();
  const isMobile = useIsMobileViewport();
  const [isMounted, setIsMounted] = useState(open);
  const [isActive, setIsActive] = useState(false);

  useScrollLock(isMounted);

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

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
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
        data-scroll-lock-exempt
        className={`absolute inset-x-0 flex max-h-[min(78svh,640px)] flex-col border border-border-muted bg-white transition-transform duration-300 ease-gemini ${
          isMobile
            ? "top-0 rounded-b-3xl shadow-[0_12px_40px_rgba(0,0,0,0.12)]"
            : "bottom-0 rounded-t-3xl shadow-[0_-12px_40px_rgba(0,0,0,0.12)]"
        } ${isActive ? "translate-y-0" : isMobile ? "-translate-y-full" : "translate-y-full"}`}
        style={
          isMobile
            ? { paddingTop: "env(safe-area-inset-top, 0px)" }
            : {
                paddingBottom:
                  "max(env(safe-area-inset-bottom, 0px), var(--keyboard-inset, 0px))",
              }
        }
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
                Здесь появятся приглашения в папки и компанию.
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
                        {item.canRespond ? (
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => onAction?.(item)}
                              className="rounded-full bg-[#2563eb] px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#1d4ed8]"
                            >
                              {item.actionLabel ?? "Принять"}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDecline?.(item)}
                              className="rounded-full border border-border-muted bg-white px-3 py-1.5 text-[11px] font-bold text-on-surface-variant transition-colors hover:bg-surface-panel"
                            >
                              {item.declineLabel ?? "Отклонить"}
                            </button>
                          </div>
                        ) : item.actionLabel ? (
                          <button
                            type="button"
                            onClick={() => onAction?.(item)}
                            className="mt-2 rounded-full bg-[#2563eb] px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#1d4ed8]"
                          >
                            {item.actionLabel}
                          </button>
                        ) : null}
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
