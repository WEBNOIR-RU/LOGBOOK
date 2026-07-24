/** Admin auth: access in memory, refresh in HttpOnly cookie. */

const LEGACY_ACCESS_KEY = "logbook_admin_access_token";
const LEGACY_REFRESH_KEY = "logbook_admin_refresh_token";
const LEGACY_SESSION_KEY = "logbook_admin_session_id";

let accessTokenMemory: string | null = null;
let sessionIdMemory: number | null = null;

function clearLegacyStorage(): void {
  localStorage.removeItem(LEGACY_ACCESS_KEY);
  localStorage.removeItem(LEGACY_REFRESH_KEY);
  localStorage.removeItem(LEGACY_SESSION_KEY);
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

/** @deprecated Refresh is HttpOnly — browsers cannot read it. */
export function getRefreshToken(): string | null {
  return null;
}

export function setTokens(access: string, refresh: string, sessionId: number): void {
  void refresh; // cookie is set by the server; keep signature for callers
  accessTokenMemory = access;
  sessionIdMemory = sessionId;
  clearLegacyStorage();
}

export function clearTokens(): void {
  accessTokenMemory = null;
  sessionIdMemory = null;
  clearLegacyStorage();
}

export function getSessionId(): number | null {
  return sessionIdMemory;
}

export function isLoggedIn(): boolean {
  return Boolean(getAccessToken());
}

export async function bootstrapAdminSession(): Promise<boolean> {
  clearLegacyStorage();
  if (accessTokenMemory) return true;
  try {
    const res = await fetch("/api/v1/admin/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({}),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      access_token: string;
      refresh_token: string;
      session_id: number;
    };
    setTokens(data.access_token, data.refresh_token, data.session_id);
    return true;
  } catch {
    return false;
  }
}
