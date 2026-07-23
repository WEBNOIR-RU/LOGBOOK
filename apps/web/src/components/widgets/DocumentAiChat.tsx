import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { usePersistedChatMessages } from "../../hooks/usePersistedChatMessages";
import { useStickyChatScroll } from "../../hooks/useStickyChatScroll";
import { loadChatHistory, type ChatMessage } from "../../lib/chatStorage";
import { processDocumentAiMessage } from "../../lib/documentAi";
import type { Document } from "../../types";
import { Icon } from "../ui/Icon";
import { AiMarkdownMessage } from "./AiMarkdownMessage";

interface DocumentAiChatProps {
  documents: Document[];
  scope: "file" | "folder";
  folderTitle?: string;
  /** Stable key for per-file / per-folder chat history */
  historyKey: string | null;
  onUpdateReport?: (documentId: string, reportMarkdown: string) => void;
  /** Без рамки и внешних отступов — на весь экран в mobile sheet */
  flush?: boolean;
  onClose?: () => void;
}

const FILE_SUGGESTIONS = [
  "Кратко по отчёту",
  "Покажи транскрибацию",
  "Найди в записи решения",
  "Добавь в отчёт: уточнить сроки",
] as const;

const FOLDER_SUGGESTIONS = [
  "Какие файлы?",
  "Кратко по папке",
  "Найди в записи демо",
  "Что умеешь?",
] as const;

function messageId() {
  return `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function formatClock(date = new Date()) {
  return date.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AiAvatar({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "md" ? "h-9 w-9" : "h-7 w-7";
  const icon = size === "md" ? "text-[15px]" : "text-[12px]";
  return (
    <div className="relative shrink-0">
      <div
        className={[
          "flex items-center justify-center rounded-xl bg-accent-blue text-white shadow-sm",
          box,
        ].join(" ")}
      >
        <Icon name="sparkles" className={icon} />
      </div>
      {size === "md" && (
        <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-accent-emerald" />
      )}
    </div>
  );
}

function UserAvatar() {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant">
      <Icon name="person" className="text-[12px]" />
    </div>
  );
}

export function DocumentAiChat({
  documents,
  scope,
  folderTitle,
  historyKey,
  onUpdateReport,
  flush = false,
  onClose,
}: DocumentAiChatProps) {
  const [messages, setMessages] = usePersistedChatMessages(historyKey);
  const [draft, setDraft] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [typedIds, setTypedIds] = useState<Record<string, true>>({});
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const documentsRef = useRef(documents);
  const {
    listRef,
    contentRef,
    bottomRef,
    handleScroll,
    handleUserScrollIntent,
    scrollToBottom,
    unlockStick,
  } = useStickyChatScroll();

  documentsRef.current = documents;

  const hasConversation = messages.length > 0;
  const suggestions = scope === "file" ? FILE_SUGGESTIONS : FOLDER_SUGGESTIONS;
  const subtitle =
    scope === "file"
      ? documents[0]
        ? `Файл · ${documents[0].title}`
        : "Файл"
      : folderTitle
        ? `Папка · ${folderTitle}`
        : "Папка";

  useEffect(() => {
    setDraft("");
    setIsThinking(false);
    unlockStick();
    if (!historyKey) {
      setTypedIds({});
      return;
    }
    const loaded = loadChatHistory(historyKey);
    setTypedIds(
      Object.fromEntries(
        loaded
          .filter((message) => message.role === "assistant")
          .map((message) => [message.id, true] as const),
      ),
    );
  }, [historyKey, unlockStick]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isThinking, scrollToBottom]);

  const markTyped = useCallback((id: string) => {
    setTypedIds((current) =>
      current[id] ? current : { ...current, [id]: true },
    );
  }, []);

  const resizeTextarea = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  };

  const copyText = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || isThinking) return;

    unlockStick();
    setMessages((current) => [
      ...current,
      {
        id: messageId(),
        role: "user",
        text,
        time: formatClock(),
      },
    ]);
    setDraft("");
    window.requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.style.height = "auto";
      }
    });
    setIsThinking(true);

    window.setTimeout(() => {
      const result = processDocumentAiMessage(
        text,
        documentsRef.current,
        scope,
      );
      if (result.updatedReport) {
        onUpdateReport?.(
          result.updatedReport.documentId,
          result.updatedReport.reportMarkdown,
        );
      }
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: "assistant",
          text: result.reply,
          time: formatClock(),
        },
      ]);
      setIsThinking(false);
    }, 700 + Math.random() * 700);
  };

  return (
    <div
      className={[
        "flex h-full min-h-0 flex-col overflow-hidden bg-surface-panel",
        flush
          ? ""
          : "rounded-xl border border-border-muted shadow-sm",
      ].join(" ")}
    >
      <header
        className={[
          "flex shrink-0 items-center justify-between gap-2 border-b border-border-muted bg-white/85 backdrop-blur-md",
          flush ? "px-3 py-2.5" : "px-3.5 py-3",
        ].join(" ")}
        style={
          flush
            ? { paddingTop: "max(0.5rem, env(safe-area-inset-top))" }
            : undefined
        }
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <AiAvatar />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold leading-tight text-on-surface">
              LOGBOOK AI
            </p>
            <p className="truncate text-[10px] font-medium text-on-surface-variant opacity-55">
              {subtitle}
            </p>
          </div>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="touch-target flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container"
            aria-label="Закрыть"
          >
            <Icon name="close" className="text-[16px]" />
          </button>
        ) : (
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container"
            aria-label="Ещё"
            title="Ещё"
          >
            <Icon name="more_vert" className="text-[16px]" />
          </button>
        )}
      </header>

      <div
        ref={listRef}
        onScroll={handleScroll}
        onWheel={handleUserScrollIntent}
        onTouchMove={handleUserScrollIntent}
        className={[
          "no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none]",
          flush ? "px-2.5 py-3" : "px-3 py-4",
        ].join(" ")}
      >
        <div ref={contentRef} className="flex min-h-full flex-col">
        {!hasConversation ? (
          <div className="flex min-h-full flex-1 flex-col items-center justify-center px-2 py-8 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-border-muted bg-white text-on-surface/35 shadow-sm">
              <Icon name="chat" className="text-[26px]" />
            </div>
            <h2 className="text-[14px] font-bold text-on-surface">
              {scope === "file" ? "Чат по файлу" : "Чат по папке"}
            </h2>
            <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-on-surface-variant opacity-60">
              {scope === "file"
                ? "Вопросы только по отчёту и транскрибации этого файла."
                : "Ассистент видит каждый файл папки: отчёты и транскрибации."}
            </p>
          </div>
        ) : (
        <div className="flex min-h-full flex-col gap-4">
          <div className="min-h-0 flex-1" aria-hidden />

          <AnimatePresence initial={false}>
            {messages.map((message) => {
              const isUser = message.role === "user";
              return (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: [0.2, 1, 0.2, 1] }}
                  className={[
                    "flex",
                    isUser ? "justify-end" : "justify-start",
                  ].join(" ")}
                >
                  <div
                    className={[
                      "flex max-w-[92%] min-w-0 gap-2",
                      isUser ? "flex-row-reverse" : "flex-row",
                    ].join(" ")}
                  >
                    {isUser ? <UserAvatar /> : <AiAvatar size="sm" />}

                    <div className="min-w-0 max-w-full">
                      <div
                        className={[
                          "rounded-2xl px-3.5 py-2.5 text-[12px] leading-relaxed shadow-sm",
                          isUser
                            ? "rounded-br-md bg-primary text-on-primary"
                            : "rounded-bl-md border border-border-muted bg-white text-on-surface",
                        ].join(" ")}
                      >
                        {isUser ? (
                          <p className="overflow-hidden break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                            {message.text}
                          </p>
                        ) : (
                          <AiMarkdownMessage
                            text={message.text}
                            animate={!typedIds[message.id]}
                            onComplete={() => markTyped(message.id)}
                          />
                        )}
                        <div
                          className={[
                            "mt-1.5 flex text-[9px] select-none opacity-55",
                            isUser ? "justify-end" : "justify-start",
                          ].join(" ")}
                        >
                          {message.time}
                        </div>
                      </div>

                      {!isUser && (
                        <div className="mt-1.5 flex items-center gap-3 pl-0.5 text-on-surface/40">
                          <button
                            type="button"
                            className="transition-colors hover:text-on-surface"
                            title="Нравится"
                            aria-label="Нравится"
                          >
                            <Icon name="thumb_up" className="text-[13px]" />
                          </button>
                          <button
                            type="button"
                            className="transition-colors hover:text-on-surface"
                            title="Не нравится"
                            aria-label="Не нравится"
                          >
                            <Icon name="thumb_down" className="text-[13px]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyText(message)}
                            className="transition-colors hover:text-on-surface"
                            title="Копировать"
                            aria-label="Копировать"
                          >
                            <Icon
                              name={
                                copiedId === message.id ? "check_circle" : "copy"
                              }
                              className="text-[13px]"
                            />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {isThinking && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex justify-start"
            >
              <div className="flex max-w-[92%] gap-2">
                <AiAvatar size="sm" />
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-border-muted bg-white px-4 py-3 shadow-sm">
                  <span className="logbook-typing-dot h-1.5 w-1.5 rounded-full bg-on-surface/40" />
                  <span className="logbook-typing-dot h-1.5 w-1.5 rounded-full bg-on-surface/40" />
                  <span className="logbook-typing-dot h-1.5 w-1.5 rounded-full bg-on-surface/40" />
                </div>
              </div>
            </motion.div>
          )}
        </div>
        )}
        <div ref={bottomRef} />
        </div>
      </div>

      <div
        className={[
          "shrink-0 bg-gradient-to-t from-surface-panel via-surface-panel to-transparent",
          flush
            ? "px-2.5 pt-1.5"
            : "px-3 pb-3 pt-2",
        ].join(" ")}
        style={
          flush
            ? {
                paddingBottom:
                  "max(0.5rem, env(safe-area-inset-bottom, 0px), var(--keyboard-inset, 0px))",
              }
            : undefined
        }
      >
        {!hasConversation && (
          <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  setDraft(suggestion);
                  window.requestAnimationFrame(() => {
                    resizeTextarea();
                    inputRef.current?.focus();
                  });
                }}
                disabled={isThinking}
                className="shrink-0 rounded-full border border-border-muted bg-white px-3 py-1.5 text-[10px] font-bold text-on-surface-variant shadow-sm transition-colors hover:border-accent-blue/35 hover:bg-accent-blue/5 hover:text-accent-blue disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            send(draft);
          }}
          className="rounded-2xl border border-border-muted bg-white shadow-sm transition-shadow focus-within:border-accent-blue/35 focus-within:shadow-md"
        >
          <div className="flex items-end gap-1 p-1.5">
            <button
              type="button"
              className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-on-surface/35 transition-colors hover:bg-surface-container hover:text-on-surface"
              aria-label="Прикрепить"
              title="Скоро"
            >
              <Icon name="attach" className="text-[15px]" />
            </button>

            <textarea
              ref={inputRef}
              value={draft}
              rows={1}
              onChange={(event) => {
                setDraft(event.target.value);
                resizeTextarea();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send(draft);
                }
              }}
              placeholder="Спросите по отчёту или записи…"
              className="max-h-28 min-h-[36px] flex-1 resize-none bg-transparent px-1 py-2 text-[12px] leading-relaxed outline-none placeholder:text-on-surface/35"
            />

            <button
              type="submit"
              disabled={isThinking || !draft.trim()}
              className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
              aria-label="Отправить"
            >
              <Icon name="send" className="text-[13px]" />
            </button>
          </div>
          <p className="px-3 pb-2 text-center text-[9px] text-on-surface/35">
            ИИ может ошибаться — сверяйте с транскрибацией
          </p>
        </form>
      </div>
    </div>
  );
}
