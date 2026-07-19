import type { ReactNode } from "react";

interface LiquidGlassProps {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  /** Компактный вариант без ряби (тосты) */
  compact?: boolean;
}

/** Общая оболочка liquid-glass (как у блока опроса). */
export function LiquidGlass({
  children,
  className = "",
  innerClassName = "",
  compact = false,
}: LiquidGlassProps) {
  return (
    <div className={`support-quiz-panel relative overflow-hidden rounded-2xl p-[1px] ${className}`}>
      <div
        className={`support-quiz-inner relative rounded-[15px] ${innerClassName}`}
      >
        <div className="support-quiz-liquid" aria-hidden="true">
          <span className="support-quiz-blob support-quiz-blob-a" />
          <span className="support-quiz-blob support-quiz-blob-b" />
          {!compact && <span className="support-quiz-blob support-quiz-blob-c" />}
          {!compact && <span className="support-quiz-ripples" />}
        </div>
        <div className="support-quiz-glass" aria-hidden="true" />
        <div className="support-quiz-glow" aria-hidden="true" />
        <div className="relative z-10">{children}</div>
      </div>
    </div>
  );
}
