import { useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useScrollLock } from "../../hooks/useScrollLock";

interface MobilePanelSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/**
 * Full-screen mobile overlay for right-panel content (AI chat, etc.).
 * Chrome (close control) is expected inside the child when needed.
 */
export function MobilePanelSheet({
  open,
  onClose,
  title = "Панель",
  children,
}: MobilePanelSheetProps) {
  const titleId = useId();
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
    const timer = window.setTimeout(() => setIsMounted(false), 320);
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

  return createPortal(
    <div
      className="fixed inset-x-0 z-[60] lg:hidden"
      role="presentation"
      style={{
        top: "var(--app-offset-top, 0px)",
        height: "var(--app-height)",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-scroll-lock-exempt
        className={`absolute inset-0 flex flex-col bg-white transition-transform duration-300 ease-gemini ${
          isActive ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <h2 id={titleId} className="sr-only">
          {title}
        </h2>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
