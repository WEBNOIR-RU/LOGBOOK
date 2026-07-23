import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useIsMobileViewport } from "../../hooks/useIsMobileViewport";
import { Icon } from "./Icon";
import { LiquidGlass } from "./LiquidGlass";

interface ToastProps {
  message: string;
  onClose: () => void;
  durationMs?: number;
}

export function Toast({ message, onClose, durationMs = 2500 }: ToastProps) {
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
    const closeTimer = window.setTimeout(() => onCloseRef.current(), durationMs + 300);

    return () => {
      window.cancelAnimationFrame(enterFrame);
      window.clearTimeout(hideTimer);
      window.clearTimeout(closeTimer);
    };
  }, [durationMs, message]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`safe-x fixed left-1/2 z-[200] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 transition-all duration-300 ease-gemini ${
        isMobile
          ? "top-[calc(3rem+env(safe-area-inset-top,0px)+0.5rem)]"
          : "bottom-6"
      } ${
        isActive
          ? "translate-y-0 opacity-100"
          : isMobile
            ? "-translate-y-4 opacity-0"
            : "translate-y-4 opacity-0"
      }`}
      role="status"
      aria-live="polite"
    >
      <LiquidGlass compact innerClassName="px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2563eb] text-white">
            <Icon name="check_circle" filled className="text-[16px]" />
          </div>
          <p className="min-w-0 flex-1 text-[13px] font-bold leading-snug text-on-surface">
            {message}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-white/70"
            aria-label="Закрыть уведомление"
          >
            <Icon name="close" className="text-[12px]" />
          </button>
        </div>
      </LiquidGlass>
    </div>,
    document.body,
  );
}
