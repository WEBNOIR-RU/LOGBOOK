import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  clearChatHistory,
  completeChat,
  fetchChatHistory,
  setChatReaction,
  type ApiUsage,
} from "../../lib/api";
import { usePersistedChatMessages } from "../../hooks/usePersistedChatMessages";
import { useStickyChatScroll } from "../../hooks/useStickyChatScroll";
import {
  formatChatUsageLabel,
  mapApiChatMessages,
} from "../../lib/chatHelpers";
import { saveChatHistory, type ChatMessage } from "../../lib/chatStorage";
import { processCalendarAiMessage } from "../../lib/calendarAi";
import type { CalendarEvent } from "../../types";
import { Icon } from "../ui/Icon";
import { AiMarkdownMessage } from "./AiMarkdownMessage";

interface CalendarAiChatProps {
  events: CalendarEvent[];
  /** Stable key for calendar chat history */
  historyKey: string | null;
  workspaceId?: number | null;
  onCreateEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (eventId: string) => void;
  /** Без рамки — на весь экран в mobile sheet */
  flush?: boolean;
  onClose?: () => void;
  usage?: ApiUsage | null;
}

const SUGGESTIONS = [
  "Добавь завтра в 15:00 Sync",
  "Что у меня сегодня?",
  "Создай встречу в пятницу в 11:00",
  "Удали Demo день",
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

export function CalendarAiChat({
  events,
  historyKey,
  workspaceId = null,
  onCreateEvent,
  onDeleteEvent,
  flush = false,
  onClose,
  usage = null,
}: CalendarAiChatProps) {
  const [messages, setMessages] = usePersistedChatMessages(historyKey);
  const [draft, setDraft] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [typedIds, setTypedIds] = useState<Record<string, true>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [hydrating, setHydrating] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const eventsRef = useRef(events);
  const {
    listRef,
    contentRef,
    bottomRef,
    handleScroll,
    handleUserScrollIntent,
    scrollToBottom,
    unlockStick,
  } = useStickyChatScroll();

  eventsRef.current = events;
  const llmEnabled = workspaceId != null;
  const usageLabel = formatChatUsageLabel(usage);

  const hasConversation = messages.length > 0;

  useEffect(() => {
    setDraft("");
    setIsThinking(false);
    setMenuOpen(false);
    unlockStick();
    if (!historyKey) {
      setTypedIds({});
      return;
    }

    let cancelled = false;
    const markTypedFrom = (loaded: ChatMessage[]) => {
      setTypedIds(
        Object.fromEntries(
          loaded
            .filter((message) => message.role === "assistant")
            .map((message) => [message.id, true] as const),
        ),
      );
    };

    if (!llmEnabled || workspaceId == null) {
      markTypedFrom(messages);
      return;
    }

    setHydrating(true);
    void fetchChatHistory({
      workspace_id: workspaceId,
      scope_type: "calendar",
      scope_id: workspaceId,
    })
      .then((result) => {
        if (cancelled) return;
        const mapped = mapApiChatMessages(result.messages);
        setMessages(mapped);
        saveChatHistory(historyKey, mapped);
        markTypedFrom(mapped);
      })
      .catch(() => {
        if (!cancelled) markTypedFrom(messages);
      })
      .finally(() => {
        if (!cancelled) setHydrating(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate on scope change
  }, [historyKey, unlockStick, llmEnabled, workspaceId, setMessages]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isThinking, scrollToBottom]);

  const clearHistory = async () => {
    setMenuOpen(false);
    if (
      !window.confirm(
        "Очистить историю этого чата? Сообщения удалятся на всех устройствах.",
      )
    ) {
      return;
    }
    if (llmEnabled && workspaceId != null) {
      try {
        await clearChatHistory({
          workspace_id: workspaceId,
          scope_type: "calendar",
          scope_id: workspaceId,
        });
      } catch {
        return;
      }
    }
    setMessages([]);
    if (historyKey) saveChatHistory(historyKey, []);
    setTypedIds({});
  };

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

  const reactTo = async (message: ChatMessage, value: "up" | "down") => {
    if (!message.serverId) return;
    const next = message.reaction === value ? null : value;
    setMessages((current) =>
      current.map((item) =>
        item.id === message.id ? { ...item, reaction: next } : item,
      ),
    );
    try {
      await setChatReaction(message.serverId, next);
    } catch {
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id
            ? { ...item, reaction: message.reaction ?? null }
            : item,
        ),
      );
    }
  };

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || isThinking) return;

    unlockStick();
    const localUserId = messageId();
    setMessages((current) => [
      ...current,
      {
        id: localUserId,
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

    void (async () => {
      try {
        const local = processCalendarAiMessage(text, eventsRef.current);
        if (local.created || local.deletedIds?.length) {
          if (local.created) onCreateEvent(local.created);
          if (local.deletedIds) {
            for (const id of local.deletedIds) onDeleteEvent(id);
          }
          setMessages((current) => [
            ...current,
            {
              id: messageId(),
              role: "assistant",
              text: local.reply,
              time: formatClock(),
            },
          ]);
          return;
        }

        if (!llmEnabled || workspaceId == null) {
          setMessages((current) => [
            ...current,
            {
              id: messageId(),
              role: "assistant",
              text: local.reply,
              time: formatClock(),
            },
          ]);
          return;
        }

        const history = messages.slice(-12).map((item) => ({
          role: item.role,
          content: item.text,
        }));
        const result = await completeChat({
          workspace_id: workspaceId,
          scope_type: "calendar",
          scope_id: workspaceId,
          message: text,
          history,
        });
        setMessages((current) => {
          const withoutOptimisticUser = current.filter(
            (item) => item.id !== localUserId,
          );
          return [
            ...withoutOptimisticUser,
            {
              id: `srv-${result.user_message.id}`,
              serverId: result.user_message.id,
              role: "user",
              text: result.user_message.content,
              time: formatClock(new Date(result.user_message.created_at)),
            },
            {
              id: `srv-${result.assistant_message.id}`,
              serverId: result.assistant_message.id,
              role: "assistant",
              text: result.assistant_message.content,
              time: formatClock(new Date(result.assistant_message.created_at)),
              reaction: result.assistant_message.reaction,
            },
          ];
        });
      } catch (err) {
        const detail =
          err instanceof Error ? err.message : "Не удалось получить ответ ИИ";
        setMessages((current) => [
          ...current,
          {
            id: messageId(),
            role: "assistant",
            text: `Не удалось получить ответ: ${detail}`,
            time: formatClock(),
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    })();
  };

  return (
    <div
      className={[
        "flex h-full min-h-0 flex-col overflow-hidden bg-surface-panel",
        flush ? "" : "rounded-xl border border-border-muted shadow-sm",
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
              Ассистент календаря · онлайн
              {hydrating ? " · …" : ""}
            </p>
            {usageLabel ? (
              <p className="mt-0.5 truncate text-[9px] font-medium text-on-surface-variant/70">
                {usageLabel}
              </p>
            ) : null}
          </div>
        </div>
        <div className="relative flex shrink-0 items-center gap-1">
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="touch-target flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container"
              aria-label="Закрыть"
            >
              <Icon name="close" className="text-[16px]" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container"
            aria-label="Ещё"
            title="Ещё"
            aria-expanded={menuOpen}
          >
            <Icon name="more_vert" className="text-[16px]" />
          </button>
          {menuOpen ? (
            <div className="absolute right-0 top-9 z-20 min-w-[180px] rounded-xl border border-border-muted bg-white py-1 shadow-lg">
              <button
                type="button"
                onClick={() => void clearHistory()}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container"
              >
                <Icon name="delete" className="text-[14px]" />
                Очистить историю
              </button>
            </div>
          ) : null}
        </div>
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
              Начните разговор
            </h2>
            <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-on-surface-variant opacity-60">
              Создавайте события обычным текстом или спросите расписание на
              день.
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
                            onClick={() => void reactTo(message, "up")}
                            disabled={!message.serverId}
                            className={[
                              "transition-colors hover:text-on-surface disabled:opacity-30",
                              message.reaction === "up" ? "text-accent-blue" : "",
                            ].join(" ")}
                            title="Нравится"
                            aria-label="Нравится"
                          >
                            <Icon name="thumb_up" className="text-[13px]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void reactTo(message, "down")}
                            disabled={!message.serverId}
                            className={[
                              "transition-colors hover:text-on-surface disabled:opacity-30",
                              message.reaction === "down"
                                ? "text-accent-blue"
                                : "",
                            ].join(" ")}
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
          flush ? "chat-flush-composer px-2.5 pt-1.5" : "px-3 pb-3 pt-2",
        ].join(" ")}
      >
        {!hasConversation && (
          <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
            {SUGGESTIONS.map((suggestion) => (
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
              placeholder="Напишите сообщение…"
              className="max-h-28 min-h-[36px] flex-1 resize-none bg-transparent px-1 py-2 text-base leading-relaxed outline-none placeholder:text-on-surface/35 md:text-[12px]"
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
            ИИ может ошибаться — проверяйте важные детали
          </p>
        </form>
      </div>
    </div>
  );
}
