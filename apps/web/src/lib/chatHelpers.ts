import type { ApiChatMessage, ApiUsage } from "./api";
import type { ChatMessage } from "./chatStorage";

function formatClock(date = new Date()) {
  return date.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatApiChatTime(iso: string): string {
  try {
    return formatClock(new Date(iso));
  } catch {
    return formatClock();
  }
}

/** Map server chat rows into local ChatMessage shape. */
export function mapApiChatMessages(rows: ApiChatMessage[]): ChatMessage[] {
  return rows
    .filter((row) => row.role === "user" || row.role === "assistant")
    .map((row) => ({
      id: `srv-${row.id}`,
      serverId: row.id,
      role: row.role as "user" | "assistant",
      text: row.content,
      time: formatApiChatTime(row.created_at),
      reaction: row.reaction ?? null,
    }));
}

/** Compact usage line for chat header. */
export function formatChatUsageLabel(usage: ApiUsage | null | undefined): string {
  if (!usage) return "";
  const parts: string[] = [];

  const chatLimit =
    usage.limit_chat_requests ??
    usage.limits?.max_chat_requests_month ??
    0;
  const chatUsed = usage.used_chat_requests ?? 0;
  if (chatLimit > 0 && chatLimit < 100_000) {
    parts.push(`Чат ${chatUsed}/${chatLimit}`);
  }

  const audioLimitH =
    usage.limit_audio_seconds > 0 ? usage.limit_audio_seconds / 3600 : 0;
  const audioUsedH = usage.used_audio_seconds / 3600;
  if (audioLimitH > 0 && audioLimitH < 100_000) {
    const usedLabel =
      Math.abs(audioUsedH - Math.round(audioUsedH)) < 0.05
        ? String(Math.round(audioUsedH))
        : audioUsedH.toFixed(1);
    const limitLabel =
      Math.abs(audioLimitH - Math.round(audioLimitH)) < 0.05
        ? String(Math.round(audioLimitH))
        : audioLimitH.toFixed(1);
    parts.push(`Аудио ${usedLabel}/${limitLabel} ч`);
  }

  if (usage.plan_slug === "owner") {
    parts.push("бессрочно");
  } else if (usage.period_end) {
    try {
      const end = new Date(usage.period_end);
      const label = end.toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short",
      });
      parts.push(`до ${label}`);
    } catch {
      // ignore
    }
  }

  return parts.join(" · ");
}
