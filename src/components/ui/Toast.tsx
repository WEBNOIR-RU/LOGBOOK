import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

interface ToastProps {
  message: string;
  onClose: () => void;
  durationMs?: number;
}

export function Toast({ message, onClose, durationMs = 2500 }: ToastProps) {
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
      className={`fixed bottom-6 left-1/2 z-[200] flex -translate-x-1/2 items-center gap-2 rounded-full bg-gray-800 px-6 py-3 text-sm font-medium text-white shadow-2xl transition-all duration-300 ease-gemini ${
        isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      }`}
      role="status"
      aria-live="polite"
    >
      <Icon name="check_circle" filled className="text-lg text-green-400" />
      {message}
    </div>,
    document.body,
  );
}
