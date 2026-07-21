/** Client-side auth token helpers. */

const ACCESS_KEY = "logbook_access_token";
const REFRESH_KEY = "logbook_refresh_token";
const SESSION_KEY = "logbook_session_id";
const AUTH_EVENT = "logbook:auth-changed";

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  session_id?: number | null;
}

let refreshInFlight: Promise<boolean> | null = null;

function notifyAuthChanged(): void {
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(tokens: TokenPair): void {
  localStorage.setItem(ACCESS_KEY, tokens.access_token);
  localStorage.setItem(REFRESH_KEY, tokens.refresh_token);
  if (tokens.session_id != null) {
    localStorage.setItem(SESSION_KEY, String(tokens.session_id));
  }
  notifyAuthChanged();
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(SESSION_KEY);
  notifyAuthChanged();
}

export function getSessionId(): number | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Rotate tokens using the stored refresh token (single-flight). */
export async function refreshSessionTokens(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;

    try {
      const response = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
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

export function isAuthenticated(): boolean {
  return Boolean(getAccessToken());
}

/** Subscribe to login/logout for React `useSyncExternalStore`. */
export function subscribeAuth(onStoreChange: () => void): () => void {
  const handler = () => onStoreChange();
  window.addEventListener(AUTH_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(AUTH_EVENT, handler);
    window.removeEventListener("storage", handler);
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
  const refreshToken = getRefreshToken();

  clearTokens();

  if (accessToken || refreshToken) {
    try {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access_token: accessToken,
          refresh_token: refreshToken,
        }),
        keepalive: true,
      });
    } catch {
      /* offline / proxy — tokens already cleared locally */
    }
  }

  window.location.assign("/login");
}
