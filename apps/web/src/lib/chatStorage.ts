export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  /** Persisted DB id when message came from / was saved via API */
  serverId?: number;
  reaction?: "up" | "down" | null;
}

const CHAT_HISTORY_KEY = "logbook.chat.v1";
const MAX_MESSAGES_PER_CONTEXT = 120;

type ChatHistoryStore = Record<string, ChatMessage[]>;

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<ChatMessage>;
  return (
    typeof row.id === "string" &&
    (row.role === "user" || row.role === "assistant") &&
    typeof row.text === "string" &&
    typeof row.time === "string"
  );
}

function readStore(): ChatHistoryStore {
  try {
    const raw = localStorage.getItem(CHAT_HISTORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const store: ChatHistoryStore = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!Array.isArray(value)) continue;
      const messages = value.filter(isChatMessage);
      if (messages.length > 0) store[key] = messages;
    }
    return store;
  } catch {
    return {};
  }
}

function writeStore(store: ChatHistoryStore): void {
  try {
    localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota / private mode errors.
  }
}

/** Load chat messages for a file, folder, or calendar context. */
export function loadChatHistory(contextKey: string): ChatMessage[] {
  if (!contextKey) return [];
  return readStore()[contextKey] ?? [];
}

/** Persist chat messages for one context (keeps the latest slice only). */
export function saveChatHistory(
  contextKey: string,
  messages: ChatMessage[],
): void {
  if (!contextKey) return;
  const store = readStore();
  if (messages.length === 0) {
    delete store[contextKey];
  } else {
    store[contextKey] = messages.slice(-MAX_MESSAGES_PER_CONTEXT);
  }
  writeStore(store);
}

/** Wipe all locally cached chat transcripts (call on logout). */
export function clearAllChatHistory(): void {
  try {
    localStorage.removeItem(CHAT_HISTORY_KEY);
  } catch {
    /* ignore */
  }
}
