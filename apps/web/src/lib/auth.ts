/** Client-side auth: access token in memory, refresh in HttpOnly cookie. */

const LEGACY_ACCESS_KEY = "logbook_access_token";
const LEGACY_REFRESH_KEY = "logbook_refresh_token";
const LEGACY_SESSION_KEY = "logbook_session_id";
const AUTH_EVENT = "logbook:auth-changed";

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  session_id?: number | null;
}

let accessTokenMemory: string | null = null;
let sessionIdMemory: number | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let bootstrapped = false;

function notifyAuthChanged(): void {
  window.dispatchEvent(new Event(AUTH_EVENT));
}

function clearLegacyStorage(): void {
  localStorage.removeItem(LEGACY_ACCESS_KEY);
  localStorage.removeItem(LEGACY_REFRESH_KEY);
  localStorage.removeItem(LEGACY_SESSION_KEY);
}

/** One-time migration off localStorage tokens. */
export function migrateLegacyTokens(): void {
  clearLegacyStorage();
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

/** @deprecated Refresh lives in HttpOnly cookie — always null for browsers. */
export function getRefreshToken(): string | null {
  return null;
}

export function setTokens(tokens: TokenPair): void {
  accessTokenMemory = tokens.access_token;
  sessionIdMemory =
    tokens.session_id != null && Number.isFinite(tokens.session_id)
      ? Number(tokens.session_id)
      : sessionIdMemory;
  clearLegacyStorage();
  notifyAuthChanged();
}

export function clearTokens(): void {
  accessTokenMemory = null;
  sessionIdMemory = null;
  clearLegacyStorage();
  notifyAuthChanged();
}

export function getSessionId(): number | null {
  return sessionIdMemory;
}

/** Rotate access token using HttpOnly refresh cookie (single-flight). */
export async function refreshSessionTokens(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const response = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      if (!response.ok) return false;
      const tokens = (await response.json()) as TokenPair;
      setTokens(tokens);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * On first load, try cookie refresh so a hard reload keeps the session
 * without storing refresh tokens in localStorage.
 */
export async function bootstrapSession(): Promise<boolean> {
  if (bootstrapped) return isAuthenticated();
  bootstrapped = true;
  migrateLegacyTokens();
  if (accessTokenMemory) return true;
  return refreshSessionTokens();
}

export function isAuthenticated(): boolean {
  return Boolean(getAccessToken());
}

/** Subscribe to login/logout for React `useSyncExternalStore`. */
export function subscribeAuth(onStoreChange: () => void): () => void {
  const handler = () => onStoreChange();
  window.addEventListener(AUTH_EVENT, handler);
  return () => {
    window.removeEventListener(AUTH_EVENT, handler);
  };
}

export function getAuthSnapshot(): boolean {
  return isAuthenticated();
}

export async function loginRequest(
  email: string,
  password: string,
): Promise<TokenPair> {
  const response = await fetch("/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    let detail = "Неверный email или пароль";
    try {
      const data = (await response.json()) as { detail?: string };
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      /* keep default */
    }
    throw new Error(detail);
  }

  return (await response.json()) as TokenPair;
}

export interface RegisterStartResult {
  email: string;
  expires_in_seconds: number;
  message: string;
  /** Present only in non-production when SMTP is not wired. */
  dev_code?: string | null;
}

async function readApiError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: string };
    if (typeof data.detail === "string") return data.detail;
  } catch {
    /* keep fallback */
  }
  return fallback;
}

export async function registerStartRequest(
  email: string,
  password: string,
): Promise<RegisterStartResult> {
  const response = await fetch("/api/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    throw new Error(await readApiError(response, "Не удалось начать регистрацию"));
  }
  return (await response.json()) as RegisterStartResult;
}

export async function registerResendRequest(
  email: string,
): Promise<RegisterStartResult> {
  const response = await fetch("/api/v1/auth/register/resend", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email }),
  });
  if (!response.ok) {
    throw new Error(await readApiError(response, "Не удалось отправить код"));
  }
  return (await response.json()) as RegisterStartResult;
}

export async function registerVerifyRequest(
  email: string,
  code: string,
): Promise<TokenPair> {
  const response = await fetch("/api/v1/auth/register/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, code }),
  });
  if (!response.ok) {
    throw new Error(await readApiError(response, "Неверный код подтверждения"));
  }
  return (await response.json()) as TokenPair;
}

export type VkAuthMode = "login" | "register" | "link";

/** Start VK ID OAuth and return the authorize URL to redirect to. */
export async function startVkAuth(
  mode: VkAuthMode,
  accessToken?: string | null,
): Promise<string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  const response = await fetch("/api/v1/auth/vk/start", {
    method: "POST",
    headers,
    credentials: "include",
    body: JSON.stringify({ mode }),
  });
  if (!response.ok) {
    throw new Error(await readApiError(response, "Не удалось начать вход через VK"));
  }
  const data = (await response.json()) as { authorize_url: string };
  return data.authorize_url;
}

/** Exchange one-time OAuth ticket for local JWT pair. */
export async function exchangeVkTicket(ticket: string): Promise<TokenPair> {
  const response = await fetch("/api/v1/auth/vk/exchange", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ ticket }),
  });
  if (!response.ok) {
    throw new Error(await readApiError(response, "Не удалось завершить вход через VK"));
  }
  return (await response.json()) as TokenPair;
}

/**
 * Clear session, best-effort revoke on server, then hard-redirect to login.
 * Hard navigation resets in-memory archive state.
 */
export async function logoutSession(): Promise<void> {
  const accessToken = getAccessToken();

  clearTokens();
  const { clearAllChatHistory } = await import("./chatStorage");
  clearAllChatHistory();

  try {
    await fetch("/api/v1/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        access_token: accessToken,
      }),
      keepalive: true,
    });
  } catch {
    /* offline / proxy — tokens already cleared locally */
  }

  window.location.assign("/login");
}
