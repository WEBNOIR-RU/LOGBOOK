import { useEffect, useRef } from "react";
import { getAccessToken, refreshSessionTokens } from "../lib/auth";

export type RealtimeEvent =
  | {
      type: "folder.members_changed";
      payload: { folder_id: number };
    }
  | {
      type: "folder.pin_changed";
      payload: { folder_id: number; pinned: boolean };
    }
  | {
      type: "document.pin_changed";
      payload: { document_id: number; pinned: boolean };
    }
  | {
      type: "notification.created";
      payload: { notification_id: number };
    }
  | {
      type: "session.revoked";
      payload: { session_id: number };
    }
  | {
      type: "session.revoked_others";
      payload: { keep_session_id: number };
    };

function parseRealtimeEvent(raw: unknown): RealtimeEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as { type?: unknown; payload?: unknown };
  if (typeof row.type !== "string" || !row.payload || typeof row.payload !== "object") {
    return null;
  }
  const payload = row.payload as Record<string, unknown>;
  if (row.type === "folder.members_changed") {
    const folderId = Number(payload.folder_id);
    if (!Number.isFinite(folderId)) return null;
    return { type: "folder.members_changed", payload: { folder_id: folderId } };
  }
  if (row.type === "folder.pin_changed") {
    const folderId = Number(payload.folder_id);
    if (!Number.isFinite(folderId) || typeof payload.pinned !== "boolean") {
      return null;
    }
    return {
      type: "folder.pin_changed",
      payload: { folder_id: folderId, pinned: payload.pinned },
    };
  }
  if (row.type === "document.pin_changed") {
    const documentId = Number(payload.document_id);
    if (!Number.isFinite(documentId) || typeof payload.pinned !== "boolean") {
      return null;
    }
    return {
      type: "document.pin_changed",
      payload: { document_id: documentId, pinned: payload.pinned },
    };
  }
  if (row.type === "notification.created") {
    const notificationId = Number(payload.notification_id);
    if (!Number.isFinite(notificationId)) return null;
    return {
      type: "notification.created",
      payload: { notification_id: notificationId },
    };
  }
  if (row.type === "session.revoked") {
    const sessionId = Number(payload.session_id);
    if (!Number.isFinite(sessionId)) return null;
    return { type: "session.revoked", payload: { session_id: sessionId } };
  }
  if (row.type === "session.revoked_others") {
    const keepSessionId = Number(payload.keep_session_id);
    if (!Number.isFinite(keepSessionId)) return null;
    return {
      type: "session.revoked_others",
      payload: { keep_session_id: keepSessionId },
    };
  }
  return null;
}

/**
 * Subscribe to authenticated SSE user events with reconnect backoff.
 */
export function useRealtimeEvents(
  enabled: boolean,
  onEvent: (event: RealtimeEvent) => void,
): void {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let retryMs = 1000;
    const controller = new AbortController();

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    const connect = async () => {
      while (!cancelled) {
        try {
          let token = getAccessToken();
          if (!token) {
            const refreshed = await refreshSessionTokens();
            if (!refreshed) break;
            token = getAccessToken();
          }
          if (!token) break;

          const response = await fetch("/api/v1/events/stream", {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "text/event-stream",
            },
            signal: controller.signal,
          });
          if (!response.ok || !response.body) {
            throw new Error(`SSE HTTP ${response.status}`);
          }

          retryMs = 1000;
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (!cancelled) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split("\n\n");
            buffer = chunks.pop() ?? "";
            for (const chunk of chunks) {
              const dataLine = chunk
                .split("\n")
                .find((line) => line.startsWith("data:"));
              if (!dataLine) continue;
              const jsonText = dataLine.replace(/^data:\s?/, "").trim();
              if (!jsonText || jsonText === "{}") continue;
              try {
                const parsed: unknown = JSON.parse(jsonText);
                const event = parseRealtimeEvent(parsed);
                if (event) onEventRef.current(event);
              } catch {
                /* ignore malformed frames */
              }
            }
          }
        } catch {
          if (cancelled || controller.signal.aborted) break;
        }

        if (cancelled || controller.signal.aborted) break;
        await sleep(retryMs);
        retryMs = Math.min(retryMs * 2, 30_000);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [enabled]);
}
