import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  loadChatHistory,
  saveChatHistory,
  type ChatMessage,
} from "../lib/chatStorage";

/**
 * Chat history scoped to one context key (file, folder, or calendar).
 * Loads from localStorage on key change and saves after each update.
 */
export function usePersistedChatMessages(
  contextKey: string | null,
): [ChatMessage[], Dispatch<SetStateAction<ChatMessage[]>>] {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const skipSaveRef = useRef(false);
  const activeKeyRef = useRef(contextKey);

  activeKeyRef.current = contextKey;

  useEffect(() => {
    if (!contextKey) {
      setMessages([]);
      return;
    }
    skipSaveRef.current = true;
    setMessages(loadChatHistory(contextKey));
  }, [contextKey]);

  useEffect(() => {
    if (!contextKey) return;
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }
    if (activeKeyRef.current !== contextKey) return;
    saveChatHistory(contextKey, messages);
  }, [contextKey, messages]);

  return [messages, setMessages];
}
