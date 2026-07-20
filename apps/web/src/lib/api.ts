/** Authenticated fetch helpers for core-api via the gateway proxy. */

import { getAccessToken, clearTokens } from "./auth";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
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

export interface ApiWorkspace {
  id: number;
  title: string;
  slug: string;
  company_id: number;
  owner_id: number;
  created_at: string;
  updated_at: string;
}

export interface ApiFolder {
  id: number;
  workspace_id: number;
  title: string;
  color_key: string;
  sort_order: number;
  created_at: string;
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

export function fetchMe(): Promise<ApiMe> {
  return apiFetch<ApiMe>("/api/v1/me");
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

export function updateProfile(payload: {
  name: string;
  surname: string;
}): Promise<ApiMe> {
  return apiFetch<ApiMe>("/api/v1/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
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
