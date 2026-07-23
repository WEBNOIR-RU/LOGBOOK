import type { ApiNotification } from "./api";
import type {
  AppNotification,
  NotificationKind,
} from "../components/layout/NotificationsPanel";

export function formatRelativeTime(iso: string): string {
  const created = new Date(iso).getTime();
  if (Number.isNaN(created)) return "";
  const diffMs = Date.now() - created;
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "только что";
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "вчера";
  if (days < 7) return `${days} дн`;
  return new Date(iso).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
  });
}

function mapApiKind(kind: ApiNotification["kind"]): NotificationKind {
  if (kind === "folder_invite" || kind === "company_invite") return "invite";
  if (kind === "share" || kind === "folder_invite_accepted") return "share";
  if (kind === "update") return "update";
  if (kind === "news") return "news";
  return "system";
}

export function mapApiNotification(row: ApiNotification): AppNotification {
  const canRespond =
    (row.kind === "folder_invite" || row.kind === "company_invite") &&
    row.invite_status === "pending";
  return {
    id: String(row.id),
    kind: mapApiKind(row.kind),
    title: row.title,
    body: row.body,
    timeLabel: formatRelativeTime(row.created_at),
    unread: !row.is_read,
    canRespond,
    actionLabel: canRespond ? "Принять" : undefined,
    declineLabel: canRespond ? "Отклонить" : undefined,
  };
}
