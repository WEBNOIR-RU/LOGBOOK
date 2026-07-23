import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "./auth";

const API_BASE = "/api/v1/admin";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((d) => (typeof d === "object" && d && "msg" in d ? String(d.msg) : String(d)))
        .join("; ");
    }
  } catch {
    /* ignore */
  }
  return res.statusText || "Ошибка запроса";
}

let refreshPromise: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
  });
  if (!res.ok) {
    clearTokens();
    return false;
  }
  const data = (await res.json()) as {
    access_token: string;
    refresh_token: string;
    session_id: number;
  };
  setTokens(data.access_token, data.refresh_token, data.session_id);
  return true;
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retry) {
    refreshPromise ??= tryRefresh().finally(() => {
      refreshPromise = null;
    });
    const ok = await refreshPromise;
    if (ok) return api<T>(path, options, false);
    throw new ApiError(401, "Сессия истекла");
  }

  if (!res.ok) {
    throw new ApiError(res.status, await parseError(res));
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  session_id: number;
};

export type Me = {
  id: number;
  email: string;
  login: string;
  name: string | null;
  surname: string | null;
  is_platform_admin: boolean;
};

export type UserItem = {
  id: number;
  login: string;
  email: string;
  name: string | null;
  surname: string | null;
  is_active: boolean;
  is_platform_admin: boolean;
  plan_id: number;
  plan_slug: string | null;
  plan_title: string | null;
  status: string;
  avatar_url: string;
};

export type Analytics = {
  overview: {
    users_total: number;
    users_active: number;
    users_admins: number;
    documents_total: number;
    transcriptions_total: number;
    companies_total: number;
    folders_total: number;
  };
  registrations: { date: string; count: number }[];
  document_uploads: { date: string; count: number }[];
  plans: {
    plan_id: number;
    slug: string;
    title: string;
    users: number;
    price_rub_month: number;
    revenue_rub_month: number;
  }[];
  revenue_rub_month: number;
};

export type SystemDashboard = {
  services: {
    name: string;
    kind: string;
    status: string;
    latency_ms: number | null;
    detail: string | null;
  }[];
  broker: {
    status: string;
    detail: string | null;
    rabbitmq_version: string | null;
    publish_rate: number;
    deliver_rate: number;
    ack_rate: number;
    connections: number;
    channels: number;
    exchanges: number;
    queues: number;
    consumers: number;
    messages_ready: number;
    messages_unacked: number;
    messages_total: number;
    mem_used_mb: number;
    mem_limit_mb: number;
    mem_percent: number;
    proc_used: number;
    proc_total: number;
    disk_free_mb: number | null;
    queues_detail: {
      name: string;
      vhost: string;
      messages: number;
      messages_ready: number;
      messages_unacked: number;
      consumers: number;
      publish_rate: number;
      deliver_rate: number;
    }[];
  };
  outbox: {
    pending: number;
    published: number;
    failed: number;
    total: number;
    by_status: Record<string, number>;
  };
  host: {
    cpu_percent: number;
    ram_percent: number;
    ram_used_mb: number;
    ram_total_mb: number;
    load_avg_1m: number | null;
  };
  database: {
    size_bytes: number;
    size_mb: number;
    connections: number;
    active_queries: number;
    cache_hit_ratio: number | null;
    deadlocks: number | null;
  };
  history: {
    ts: string;
    cpu_percent: number;
    ram_percent: number;
    ram_used_mb: number;
    db_size_mb: number;
    db_connections: number;
    rmq_mem_percent: number;
    rmq_messages: number;
    rmq_publish_rate: number;
  }[];
  postgres_ok: boolean;
  healthy_count: number;
  total_count: number;
};

export type SchemaGraph = {
  tables: {
    name: string;
    columns: {
      name: string;
      data_type: string;
      is_nullable: boolean;
      is_primary_key: boolean;
    }[];
  }[];
  foreign_keys: {
    constraint_name: string;
    from_table: string;
    from_column: string;
    to_table: string;
    to_column: string;
  }[];
};

export type TableRows = {
  table: string;
  columns: string[];
  rows: Record<string, unknown>[];
  total: number;
  page: number;
  page_size: number;
  primary_key: string[];
};

export type SqlResult = {
  columns: string[];
  rows: Record<string, unknown>[];
  rows_affected: number | null;
  truncated: boolean;
  statement_type: string;
};

export type SavedQuery = {
  id: number;
  title: string;
  sql_text: string;
  created_at: string;
  updated_at: string;
};

export type AuditItem = {
  id: number;
  user_id: number;
  user_email: string | null;
  action: string;
  sql_text: string | null;
  params: string | null;
  rows_affected: number | null;
  ip_address: string | null;
  error: string | null;
  created_at: string;
};
