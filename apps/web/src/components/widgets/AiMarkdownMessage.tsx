import { useEffect, useMemo, useRef, useState } from "react";
import { markdownToReportHtml } from "../../lib/reportMarkdown";

interface AiMarkdownMessageProps {
  text: string;
  /** Печать только для свежего ответа */
  animate?: boolean;
  onComplete?: () => void;
  className?: string;
}

function nextRevealIndex(text: string, current: number): number {
  if (current >= text.length) return text.length;

  // Добиваем до конца слова / строки — меньше скачков Markdown-дерева
  const slice = text.slice(current);
  const lineBreak = slice.indexOf("\n");
  if (lineBreak >= 0 && lineBreak <= 28) {
    return current + lineBreak + 1;
  }

  const space = slice.search(/[\s]/);
  if (space > 0 && space <= 12) {
    return current + space + (slice[space] === "\n" ? 0 : 1);
  }

  return current + 1;
}

/**
 * Ответ ассистента: Markdown в режиме просмотра + эффект печати.
 * Скролл чата не трогает — только меняет контент.
 */
export function AiMarkdownMessage({
  text,
  animate = false,
  onComplete,
  className = "",
}: AiMarkdownMessageProps) {
  const [visibleChars, setVisibleChars] = useState(() =>
    animate ? 0 : text.length,
  );
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!animate) {
      setVisibleChars(text.length);
      return;
    }

    setVisibleChars(0);
    let current = 0;
    let timer = 0;
    let completed = false;

    const tick = () => {
      current = nextRevealIndex(text, current);
      setVisibleChars(current);

      if (current >= text.length) {
        if (!completed) {
          completed = true;
          onCompleteRef.current?.();
        }
        return;
      }

      const remaining = text.length - current;
      const delay = remaining > 160 ? 32 : remaining > 60 ? 40 : 52;
      timer = window.setTimeout(tick, delay);
    };

    timer = window.setTimeout(tick, 70);

    return () => {
      window.clearTimeout(timer);
    };
  }, [animate, text]);

  const slice = text.slice(0, visibleChars);
  const html = useMemo(() => markdownToReportHtml(slice || " "), [slice]);
  const isTyping = animate && visibleChars < text.length;

  return (
    <div
      className={["relative min-w-0", className].join(" ")}
      style={{ overflowAnchor: "none" }}
    >
      <div
        className="chat-md overflow-hidden break-words [overflow-wrap:anywhere]"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {isTyping && (
        <span
          className="ml-0.5 inline-block h-[0.9em] w-[2px] translate-y-[0.1em] animate-pulse bg-accent-blue align-text-bottom"
          aria-hidden
        />
      )}
    </div>
  );
}
