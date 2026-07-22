import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useScrollLock } from "../../hooks/useScrollLock";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  labelledBy?: string;
  panelClassName?: string;
}

const TRANSITION_MS = 300;

export function Modal({
  open,
  onClose,
  children,
  labelledBy,
  panelClassName = "max-w-sm",
}: ModalProps) {
  const [isMounted, setIsMounted] = useState(open);
  const [isActive, setIsActive] = useState(false);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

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
    const timer = window.setTimeout(() => setIsMounted(false), TRANSITION_MS);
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

  useEffect(() => {
    if (!isActive) return;
    const focusable = panelRef.current?.querySelector<HTMLElement>(
      "input, textarea, button, select, [tabindex]:not([tabindex='-1'])",
    );
    focusable?.focus();
  }, [isActive]);

  if (!isMounted || typeof document === "undefined") return null;

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-sm transition-all duration-300 ease-gemini max-md:items-end max-md:p-0 ${
        isActive ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
      }`}
      onClick={handleBackdropClick}
      role="presentation"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? titleId}
        data-scroll-lock-exempt
        className={`w-full rounded-3xl bg-white p-6 shadow-2xl transition-all duration-300 ease-gemini max-md:max-h-[90svh] max-md:overflow-y-auto max-md:rounded-b-none max-md:rounded-t-2xl max-md:p-5 max-md:pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] ${panelClassName} ${
          isActive
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-95 opacity-0"
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
