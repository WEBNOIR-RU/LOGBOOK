/** Authenticated fetch helpers for core-api via the gateway proxy. */

import { getAccessToken, clearTokens, refreshSessionTokens } from "./auth";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  retried = false,
): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const isFormData =
    typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers, credentials: "include" });
  if (response.status === 401 && !retried) {
    const refreshed = await refreshSessionTokens();
    if (refreshed) {
      return apiFetch<T>(path, init, true);
    }
    clearTokens();
    if (!window.location.pathname.startsWith("/login")) {
      window.location.assign("/login");
    }
    throw new ApiError(401, "Требуется вход");
  }
  if (response.status === 401) {
    clearTokens();
    if (!window.location.pathname.startsWith("/login")) {
      window.location.assign("/login");
    }
    throw new ApiError(401, "Требуется вход");
  }
  if (!response.ok) {
    let detail = `Ошибка API (${response.status})`;
    try {
      const data = (await response.json()) as { detail?: string };
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      /* keep default */
    }
    throw new ApiError(response.status, detail);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export interface ApiMe {
  id: number;
  login: string;
  email: string;
  name: string | null;
  surname: string | null;
  status: string;
  avatar_url: string;
  is_active: boolean;
  plan_id: number;
  marketing_opt_in: boolean;
}

export interface ApiUsage {
  plan_id: number;
  plan_slug: string;
  plan_title: string;
  used_audio_seconds: number;
  limit_audio_seconds: number;
  document_count: number;
  limits: Record<string, number>;
  used_chat_requests?: number;
  limit_chat_requests?: number;
  period_start?: string;
  period_end?: string;
  plan_period_end_at?: string | null;
  plan_expiring_soon?: boolean;
}

export interface ApiWorkspace {
  id: number;
  title: string;
  slug: string;
  company_id: number;
  owner_id: number;
  created_at: string;
  updated_at: string;
}

export interface ApiFolderMember {
  id: number;
  login: string;
  email: string;
  name: string;
  role: "owner" | "member";
  avatar_url: string;
}

export interface ApiFolder {
  id: number;
  workspace_id: number;
  title: string;
  subtitle?: string;
  color_key: string;
  sort_order: number;
  created_at: string;
  owner_id: number;
  owner_name: string;
  visibility: "private" | "shared";
  origin: "owned" | "invited";
  member_count: number;
  members: ApiFolderMember[];
  pinned?: boolean;
}

export interface ApiUserSearchHit {
  id: number;
  login: string;
  email: string;
  name: string | null;
  surname: string | null;
  avatar_url: string;
}

export interface ApiDocumentListItem {
  id: number;
  workspace_id: number;
  folder_id: number | null;
  title: string;
  status: string;
  created_at: string;
  updated_at: string;
  report_type_id: number | null;
  has_report?: boolean;
  asset_count?: number;
  pinned?: boolean;
}

export interface ApiDocumentDetail extends ApiDocumentListItem {
  creator_id: number | null;
  transcription: {
    id: number;
    status: string;
    language: string | null;
    duration_seconds: number | null;
    error_message: string | null;
    text: string | null;
  } | null;
  report: {
    id: number;
    status: string;
    report_type_id: number | null;
    content_markdown: string | null;
    error_message: string | null;
  } | null;
}

export type ApiCalendarScope = "personal" | "company";

export interface ApiCalendarEvent {
  id: number;
  workspace_id: number;
  creator_id: number | null;
  scope: ApiCalendarScope;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ApiCalendarEventCreate {
  scope: ApiCalendarScope;
  title: string;
  description?: string | null;
  starts_at: string;
  ends_at: string;
  status?: string;
}

export interface ApiCalendarEventUpdate {
  scope?: ApiCalendarScope;
  title?: string;
  description?: string | null;
  starts_at?: string;
  ends_at?: string;
  status?: string;
}

export function fetchMe(): Promise<ApiMe> {
  return apiFetch<ApiMe>("/api/v1/me");
}

export function fetchUsage(): Promise<ApiUsage> {
  return apiFetch<ApiUsage>("/api/v1/me/usage");
}

export interface ApiIdentity {
  id: number;
  provider: string;
  provider_user_id: string;
  email: string | null;
  created_at: string;
}

export function fetchIdentities(): Promise<ApiIdentity[]> {
  return apiFetch<ApiIdentity[]>("/api/v1/me/identities");
}

export function unlinkVkIdentity(): Promise<void> {
  return apiFetch<void>("/api/v1/me/identities/vk", { method: "DELETE" });
}

export function unlinkTelegramIdentity(): Promise<void> {
  return apiFetch<void>("/api/v1/me/identities/telegram", { method: "DELETE" });
}

export interface TelegramLinkStart {
  deep_link: string;
  bot_username: string;
  expires_in_seconds: number;
}

export function startTelegramLink(): Promise<TelegramLinkStart> {
  return apiFetch<TelegramLinkStart>("/api/v1/me/telegram/link", {
    method: "POST",
  });
}

export function updateProfile(payload: {
  name: string;
  surname: string;
}): Promise<ApiMe> {
  return apiFetch<ApiMe>("/api/v1/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function uploadAvatar(file: Blob, filename = "avatar.jpg"): Promise<ApiMe> {
  const body = new FormData();
  body.append("file", file, filename);
  return apiFetch<ApiMe>("/api/v1/me/avatar", {
    method: "POST",
    body,
  });
}

export function deleteAvatar(): Promise<ApiMe> {
  return apiFetch<ApiMe>("/api/v1/me/avatar", {
    method: "DELETE",
  });
}

export interface EmailChangeStartResult {
  email: string;
  expires_in_seconds: number;
  message: string;
  dev_code?: string | null;
}

export function startEmailChange(email: string): Promise<EmailChangeStartResult> {
  return apiFetch<EmailChangeStartResult>("/api/v1/me/email/change", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function resendEmailChange(email: string): Promise<EmailChangeStartResult> {
  return apiFetch<EmailChangeStartResult>("/api/v1/me/email/resend", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function verifyEmailChange(email: string, code: string): Promise<ApiMe> {
  return apiFetch<ApiMe>("/api/v1/me/email/verify", {
    method: "POST",
    body: JSON.stringify({ email, code }),
  });
}

export function fetchWorkspaces(): Promise<ApiWorkspace[]> {
  return apiFetch<ApiWorkspace[]>("/api/v1/workspaces");
}

export function fetchFolders(workspaceId: number): Promise<ApiFolder[]> {
  return apiFetch<ApiFolder[]>(`/api/v1/workspaces/${workspaceId}/folders`);
}

export function createFolderApi(
  workspaceId: number,
  payload: {
    title: string;
    subtitle?: string;
    color_key?: string;
    sort_order?: number;
  },
): Promise<ApiFolder> {
  return apiFetch<ApiFolder>(`/api/v1/workspaces/${workspaceId}/folders`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateFolderApi(
  folderId: number,
  payload: {
    title?: string;
    subtitle?: string;
    color_key?: string;
  },
): Promise<ApiFolder> {
  return apiFetch<ApiFolder>(`/api/v1/folders/${folderId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteFolderApi(folderId: number): Promise<void> {
  return apiFetch<void>(`/api/v1/folders/${folderId}`, {
    method: "DELETE",
  });
}

export function setFolderPin(folderId: number, pinned: boolean): Promise<void> {
  return apiFetch<void>(`/api/v1/folders/${folderId}/pin`, {
    method: "PUT",
    body: JSON.stringify({ pinned }),
  });
}

export function setDocumentPin(documentId: number, pinned: boolean): Promise<void> {
  return apiFetch<void>(`/api/v1/documents/${documentId}/pin`, {
    method: "PUT",
    body: JSON.stringify({ pinned }),
  });
}

export function searchUsers(query: string): Promise<ApiUserSearchHit[]> {
  const qs = new URLSearchParams({ q: query });
  return apiFetch<ApiUserSearchHit[]>(`/api/v1/users/search?${qs}`);
}

export function addFolderMember(
  folderId: number,
  userId: number,
): Promise<ApiFolderMember> {
  return apiFetch<ApiFolderMember>(`/api/v1/folders/${folderId}/members`, {
    method: "POST",
    body: JSON.stringify({ user_id: userId }),
  });
}

export function removeFolderMember(
  folderId: number,
  userId: number,
): Promise<void> {
  return apiFetch<void>(`/api/v1/folders/${folderId}/members/${userId}`, {
    method: "DELETE",
  });
}

export function leaveFolder(folderId: number): Promise<void> {
  return apiFetch<void>(`/api/v1/folders/${folderId}/leave`, {
    method: "POST",
  });
}

export interface ApiInvite {
  id: number;
  kind: "folder" | "company";
  status: "pending" | "accepted" | "declined" | "cancelled";
  folder_id: number | null;
  company_id: number | null;
  inviter_id: number;
  invitee_id: number;
  created_at: string;
}

export type ApiCompanyRole = "owner" | "admin" | "member";

export interface ApiTeamCompany {
  id: number;
  name: string;
  description: string | null;
  logo_url: string | null;
  owner_id: number;
  workspace_id: number;
  member_count: number;
  my_role: ApiCompanyRole;
  can_manage: boolean;
}

export interface ApiCompanyMember {
  id: number;
  user_id: number;
  login: string;
  email: string;
  name: string;
  role: ApiCompanyRole;
  department: string | null;
  avatar_url: string;
  joined_at: string;
}

export interface ApiCompanyCreate {
  name: string;
  description?: string | null;
  logo_url?: string | null;
}

export function fetchMyTeamCompany(): Promise<ApiTeamCompany | null> {
  return apiFetch<ApiTeamCompany | null>("/api/v1/companies/me");
}

export function createTeamCompany(
  payload: ApiCompanyCreate,
): Promise<ApiTeamCompany> {
  return apiFetch<ApiTeamCompany>("/api/v1/companies", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCompanyMembers(
  companyId: number,
): Promise<ApiCompanyMember[]> {
  return apiFetch<ApiCompanyMember[]>(
    `/api/v1/companies/${companyId}/members`,
  );
}

export type ApiNotificationKind =
  | "folder_invite"
  | "company_invite"
  | "folder_invite_accepted"
  | "system"
  | "update"
  | "news"
  | "share";

export interface ApiNotification {
  id: number;
  kind: ApiNotificationKind;
  title: string;
  body: string;
  invite_id: number | null;
  payload: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
  invite_status:
    | "pending"
    | "accepted"
    | "declined"
    | "cancelled"
    | null;
}

export function inviteFolderMember(
  folderId: number,
  userId: number,
): Promise<ApiInvite> {
  return apiFetch<ApiInvite>(`/api/v1/folders/${folderId}/invites`, {
    method: "POST",
    body: JSON.stringify({ user_id: userId }),
  });
}

export function inviteCompanyMember(
  companyId: number,
  userId: number,
): Promise<ApiInvite> {
  return apiFetch<ApiInvite>(`/api/v1/companies/${companyId}/invites`, {
    method: "POST",
    body: JSON.stringify({ user_id: userId }),
  });
}

export function fetchCompanyPendingInviteCount(
  companyId: number,
): Promise<{ count: number }> {
  return apiFetch<{ count: number }>(
    `/api/v1/companies/${companyId}/invites/pending-count`,
  );
}

export function fetchPushPublicKey(): Promise<{ public_key: string }> {
  return apiFetch<{ public_key: string }>("/api/v1/push/vapid-public-key");
}

export function upsertPushSubscription(body: {
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<void> {
  return apiFetch<void>("/api/v1/push/subscriptions", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function deletePushSubscription(body: {
  endpoint: string;
}): Promise<void> {
  return apiFetch<void>("/api/v1/push/subscriptions", {
    method: "DELETE",
    body: JSON.stringify(body),
  });
}

export function fetchNotifications(): Promise<ApiNotification[]> {
  return apiFetch<ApiNotification[]>("/api/v1/notifications");
}

export function markNotificationRead(
  notificationId: number,
): Promise<ApiNotification> {
  return apiFetch<ApiNotification>(
    `/api/v1/notifications/${notificationId}/read`,
    { method: "POST" },
  );
}

export function markAllNotificationsRead(): Promise<void> {
  return apiFetch<void>("/api/v1/notifications/read-all", {
    method: "POST",
  });
}

export function acceptNotification(
  notificationId: number,
): Promise<ApiNotification> {
  return apiFetch<ApiNotification>(
    `/api/v1/notifications/${notificationId}/accept`,
    { method: "POST" },
  );
}

export function declineNotification(
  notificationId: number,
): Promise<ApiNotification> {
  return apiFetch<ApiNotification>(
    `/api/v1/notifications/${notificationId}/decline`,
    { method: "POST" },
  );
}

export function fetchFolderDocuments(
  folderId: number,
): Promise<ApiDocumentListItem[]> {
  return apiFetch<ApiDocumentListItem[]>(
    `/api/v1/folders/${folderId}/documents`,
  );
}

export function fetchDocuments(
  workspaceId: number,
): Promise<ApiDocumentListItem[]> {
  return apiFetch<ApiDocumentListItem[]>(
    `/api/v1/workspaces/${workspaceId}/documents`,
  );
}

export function fetchDocumentDetail(
  documentId: number,
): Promise<ApiDocumentDetail> {
  return apiFetch<ApiDocumentDetail>(`/api/v1/documents/${documentId}`);
}

export interface UploadProgressOptions {
  /** Called with 0–100 while bytes are sent to the server. */
  onUploadProgress?: (percent: number) => void;
}

/**
 * Multipart upload with optional progress (XHR). Retries once after token refresh.
 */
async function apiUploadFormData<T>(
  path: string,
  body: FormData,
  options: UploadProgressOptions = {},
  retried = false,
): Promise<T> {
  const token = getAccessToken();

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !options.onUploadProgress) return;
      const percent = Math.min(
        100,
        Math.round((event.loaded / event.total) * 100),
      );
      options.onUploadProgress(percent);
    };

    xhr.onload = () => {
      void (async () => {
        if (xhr.status === 401 && !retried) {
          const refreshed = await refreshSessionTokens();
          if (refreshed) {
            try {
              resolve(await apiUploadFormData<T>(path, body, options, true));
            } catch (error) {
              reject(error);
            }
            return;
          }
          clearTokens();
          if (!window.location.pathname.startsWith("/login")) {
            window.location.assign("/login");
          }
          reject(new ApiError(401, "Требуется вход"));
          return;
        }
        if (xhr.status === 401) {
          clearTokens();
          if (!window.location.pathname.startsWith("/login")) {
            window.location.assign("/login");
          }
          reject(new ApiError(401, "Требуется вход"));
          return;
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          let detail = `Ошибка API (${xhr.status})`;
          try {
            const data = JSON.parse(xhr.responseText) as { detail?: string };
            if (typeof data.detail === "string") detail = data.detail;
          } catch {
            /* keep default */
          }
          reject(new ApiError(xhr.status, detail));
          return;
        }
        if (xhr.status === 204 || !xhr.responseText) {
          resolve(undefined as T);
          return;
        }
        try {
          resolve(JSON.parse(xhr.responseText) as T);
        } catch {
          reject(new ApiError(xhr.status, "Некорректный ответ сервера"));
        }
      })();
    };

    xhr.onerror = () => {
      reject(new ApiError(0, "Ошибка сети при загрузке файла"));
    };
    xhr.onabort = () => {
      reject(new ApiError(0, "Загрузка отменена"));
    };

    xhr.send(body);
  });
}

export function createDocumentApi(
  workspaceId: number,
  payload: {
    title: string;
    audio: File;
    folderId?: number | null;
    reportTypeId?: number | null;
  },
  options?: UploadProgressOptions,
): Promise<ApiDocumentDetail> {
  const body = new FormData();
  body.append("title", payload.title);
  body.append("audio", payload.audio);
  if (payload.folderId != null) {
    body.append("folder_id", String(payload.folderId));
  }
  if (payload.reportTypeId != null) {
    body.append("report_type_id", String(payload.reportTypeId));
  }
  return apiUploadFormData<ApiDocumentDetail>(
    `/api/v1/workspaces/${workspaceId}/documents`,
    body,
    options,
  );
}

export function deleteDocumentApi(documentId: number): Promise<void> {
  return apiFetch<void>(`/api/v1/documents/${documentId}`, {
    method: "DELETE",
  });
}

export function processDocumentApi(
  documentId: number,
): Promise<ApiDocumentDetail> {
  return apiFetch<ApiDocumentDetail>(
    `/api/v1/documents/${documentId}/process`,
    { method: "POST" },
  );
}

export function moveDocumentApi(
  documentId: number,
  folderId: number | null,
): Promise<ApiDocumentDetail> {
  return apiFetch<ApiDocumentDetail>(`/api/v1/documents/${documentId}`, {
    method: "PATCH",
    body: JSON.stringify({ folder_id: folderId }),
  });
}

export function renameDocumentApi(
  documentId: number,
  title: string,
): Promise<ApiDocumentDetail> {
  return apiFetch<ApiDocumentDetail>(`/api/v1/documents/${documentId}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export function fetchCalendarEvents(
  workspaceId: number,
  params?: {
    scope?: ApiCalendarScope;
    from?: string;
    to?: string;
  },
): Promise<ApiCalendarEvent[]> {
  const search = new URLSearchParams();
  if (params?.scope) search.set("scope", params.scope);
  if (params?.from) search.set("from", params.from);
  if (params?.to) search.set("to", params.to);
  const qs = search.toString();
  return apiFetch<ApiCalendarEvent[]>(
    `/api/v1/workspaces/${workspaceId}/calendar-events${qs ? `?${qs}` : ""}`,
  );
}

export function createCalendarEventApi(
  workspaceId: number,
  payload: ApiCalendarEventCreate,
): Promise<ApiCalendarEvent> {
  return apiFetch<ApiCalendarEvent>(
    `/api/v1/workspaces/${workspaceId}/calendar-events`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function updateCalendarEventApi(
  eventId: number,
  payload: ApiCalendarEventUpdate,
): Promise<ApiCalendarEvent> {
  return apiFetch<ApiCalendarEvent>(`/api/v1/calendar-events/${eventId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteCalendarEventApi(eventId: number): Promise<void> {
  return apiFetch<void>(`/api/v1/calendar-events/${eventId}`, {
    method: "DELETE",
  });
}

export interface ApiSessionItem {
  id: number;
  device_label: string;
  ip_address: string | null;
  created_at: string;
  last_active: string;
  is_current: boolean;
}

export function fetchMySessions(): Promise<ApiSessionItem[]> {
  return apiFetch<ApiSessionItem[]>("/api/v1/me/sessions");
}

export function revokeSession(sessionId: number): Promise<void> {
  return apiFetch<void>(`/api/v1/me/sessions/${sessionId}`, {
    method: "DELETE",
  });
}

export function revokeOtherSessions(): Promise<void> {
  return apiFetch<void>("/api/v1/me/sessions/revoke-others", {
    method: "POST",
  });
}

export type ChatScopeType = "document" | "folder" | "calendar";

export interface ApiChatMessage {
  id: number;
  role: string;
  content: string;
  created_at: string;
  reaction: "up" | "down" | null;
}

export interface ApiChatCompleteResponse {
  user_message: ApiChatMessage;
  assistant_message: ApiChatMessage;
}

export function completeChat(payload: {
  workspace_id: number;
  scope_type: ChatScopeType;
  scope_id: number;
  message: string;
  history?: { role: "user" | "assistant"; content: string }[];
}): Promise<ApiChatCompleteResponse> {
  return apiFetch<ApiChatCompleteResponse>("/api/v1/chat/completions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchChatHistory(params: {
  workspace_id: number;
  scope_type: ChatScopeType;
  scope_id: number;
}): Promise<{ messages: ApiChatMessage[] }> {
  const qs = new URLSearchParams({
    workspace_id: String(params.workspace_id),
    scope_type: params.scope_type,
    scope_id: String(params.scope_id),
  });
  return apiFetch<{ messages: ApiChatMessage[] }>(`/api/v1/chat/history?${qs}`);
}

export function clearChatHistory(params: {
  workspace_id: number;
  scope_type: ChatScopeType;
  scope_id: number;
}): Promise<{ deleted: number }> {
  const qs = new URLSearchParams({
    workspace_id: String(params.workspace_id),
    scope_type: params.scope_type,
    scope_id: String(params.scope_id),
  });
  return apiFetch<{ deleted: number }>(`/api/v1/chat/history?${qs}`, {
    method: "DELETE",
  });
}

export function setChatReaction(
  messageId: number,
  reaction: "up" | "down" | null,
): Promise<{ message_id: number; reaction: "up" | "down" | null }> {
  return apiFetch(`/api/v1/chat/messages/${messageId}/reaction`, {
    method: "PUT",
    body: JSON.stringify({ reaction }),
  });
}

export function submitProductSurvey(payload: {
  survey_key?: string;
  answers: Record<string, string | string[] | number>;
}): Promise<{ id: number; survey_key: string; created_at: string }> {
  return apiFetch("/api/v1/surveys/product", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface WorkspaceAnnouncement {
  id: number;
  title: string;
  body: string;
  severity: string;
  created_at: string;
}

export function fetchActiveAnnouncements(): Promise<WorkspaceAnnouncement[]> {
  return apiFetch<WorkspaceAnnouncement[]>("/api/v1/announcements/active");
}

export function dismissAnnouncement(announcementId: number): Promise<void> {
  return apiFetch<void>(`/api/v1/announcements/${announcementId}/dismiss`, {
    method: "POST",
  });
}
