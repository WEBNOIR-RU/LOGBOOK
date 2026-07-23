import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useIsMobileViewport } from "../../hooks/useIsMobileViewport";
import type { AppNotification } from "../layout/NotificationsPanel";
import { Icon } from "./Icon";
import { LiquidGlass } from "./LiquidGlass";

const KIND_ICON: Record<AppNotification["kind"], string> = {
  invite: "person_add",
  share: "share",
  update: "sparkles",
  news: "newspaper",
  system: "megaphone",
};

interface NotificationToastProps {
  notification: AppNotification;
  onOpen: () => void;
  onClose: () => void;
  durationMs?: number;
}

export function NotificationToast({
  notification,
  onOpen,
  onClose,
  durationMs = 6000,
}: NotificationToastProps) {
  const isMobile = useIsMobileViewport();
  const [isActive, setIsActive] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setIsActive(false);
    const enterFrame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setIsActive(true));
    });

    const hideTimer = window.setTimeout(() => setIsActive(false), durationMs);
    const closeTimer = window.setTimeout(
      () => onCloseRef.current(),
      durationMs + 320,
    );

    return () => {
      window.cancelAnimationFrame(enterFrame);
      window.clearTimeout(hideTimer);
      window.clearTimeout(closeTimer);
    };
  }, [durationMs, notification.id]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`safe-x fixed left-1/2 z-[220] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 transition-all duration-300 ease-gemini ${
        isMobile
          ? "top-[calc(3rem+env(safe-area-inset-top,0px)+0.5rem)]"
          : "top-4"
      } ${
        isActive
          ? "translate-y-0 opacity-100"
          : "-translate-y-4 opacity-0"
      }`}
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={() => {
          onOpen();
          onClose();
        }}
        className="w-full text-left"
      >
        <LiquidGlass compact innerClassName="px-4 py-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2563eb] text-white shadow-sm">
              <Icon
                name={KIND_ICON[notification.kind]}
                className="text-[16px]"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#2563eb]">
                Новое уведомление
              </p>
              <p className="mt-0.5 text-[13px] font-bold leading-snug text-on-surface">
                {notification.title}
              </p>
              <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-on-surface-variant opacity-75">
                {notification.body}
              </p>
            </div>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onClose();
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-white/70"
              aria-label="Закрыть уведомление"
            >
              <Icon name="close" className="text-[12px]" />
            </button>
          </div>
        </LiquidGlass>
      </button>
    </div>,
    document.body,
  );
}
