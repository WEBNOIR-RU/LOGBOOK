import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { processCalendarAiMessage } from "../../lib/calendarAi";
import type { CalendarEvent } from "../../types";
import { Icon } from "../ui/Icon";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface CalendarAiChatProps {
  events: CalendarEvent[];
  onCreateEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (eventId: string) => void;
}

const SUGGESTIONS = [
  "Добавь завтра в 15:00 Sync",
  "Что у меня сегодня?",
  "Создай встречу в пятницу в 11:00",
] as const;

function messageId() {
  return `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function CalendarAiChat({
  events,
  onCreateEvent,
  onDeleteEvent,
}: CalendarAiChatProps) {
  const listId = useId();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Я ассистент календаря. Напишите, какое событие создать — или спросите расписание на день.",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const eventsRef = useRef(events);
  eventsRef.current = events;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isThinking]);

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || isThinking) return;

    const userMessage: ChatMessage = {
      id: messageId(),
      role: "user",
      text,
    };
    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setIsThinking(true);

    window.setTimeout(() => {
      const result = processCalendarAiMessage(text, eventsRef.current);
      if (result.created) onCreateEvent(result.created);
      if (result.deletedIds) {
        for (const id of result.deletedIds) onDeleteEvent(id);
      }
      setMessages((current) => [
        ...current,
        {
          id: messageId(),
          role: "assistant",
          text: result.reply,
        },
      ]);
      setIsThinking(false);
    }, 450 + Math.random() * 350);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border-muted bg-white shadow-sm">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-border-muted px-3.5 py-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-blue/10 text-accent-blue">
          <Icon name="sparkles" className="text-[16px]" />
        </div>
        <div className="min-w-0">
          <p className="text-[12px] font-bold text-on-surface">ИИ-календарь</p>
          <p className="truncate text-[10px] text-on-surface-variant opacity-55">
            Создаёт события из обычного текста
          </p>
        </div>
      </div>

      <div
        id={listId}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-3"
      >
        <AnimatePresence initial={false}>
          {messages.map((message) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.2, 1, 0.2, 1] }}
              className={[
                "flex",
                message.role === "user" ? "justify-end" : "justify-start",
              ].join(" ")}
            >
              <div
                className={[
                  "max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[12px] leading-snug",
                  message.role === "user"
                    ? "rounded-br-md bg-primary text-on-primary"
                    : "rounded-bl-md border border-border-muted bg-surface-panel text-on-surface",
                ].join(" ")}
              >
                {message.text}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {isThinking && (
          <div className="flex justify-start">
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-border-muted bg-surface-panel px-3 py-2">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-blue" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-blue [animation-delay:120ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-blue [animation-delay:240ms]" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {messages.length <= 2 && (
        <div className="flex shrink-0 flex-wrap gap-1.5 border-t border-border-muted px-3 py-2">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => send(suggestion)}
              disabled={isThinking}
              className="rounded-full border border-border-muted bg-white px-2.5 py-1 text-[10px] font-bold text-on-surface-variant transition-colors hover:border-accent-blue/30 hover:bg-accent-blue/5 hover:text-accent-blue disabled:opacity-50"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      <form
        className="shrink-0 border-t border-border-muted p-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          send(draft);
        }}
      >
        <div className="flex items-end gap-1.5 rounded-xl border border-border-muted bg-surface-panel px-2 py-1.5 focus-within:border-accent-blue/40">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send(draft);
              }
            }}
            rows={2}
            placeholder="Например: добавь завтра в 15:00 Sync…"
            className="max-h-24 min-h-[40px] flex-1 resize-none bg-transparent px-1 py-1 text-[12px] outline-none placeholder:text-on-surface/35"
          />
          <button
            type="submit"
            disabled={!draft.trim() || isThinking}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary transition-opacity hover:opacity-90 disabled:opacity-35"
            aria-label="Отправить"
          >
            <Icon name="north_east" className="text-[13px]" />
          </button>
        </div>
      </form>
    </div>
  );
}
