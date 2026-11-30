import { API_BASE_URL } from "../config";
import type {
  AuditorDashboardResponse,
  LoadPalletPayload,
  OperationResponse,
  Role,
  ShuttleStatus,
  User,
  WarehouseMapResponse,
} from "../types";

const ACCESS_TOKEN_KEY = "wms_access_token";
const REFRESH_TOKEN_KEY = "wms_refresh_token";
const USER_KEY = "wms_user";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getStoredTokens(): {
  access: string | null;
  refresh: string | null;
} {
  return {
    access: localStorage.getItem(ACCESS_TOKEN_KEY),
    refresh: localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function setStoredSession(access: string, refresh: string, user: User): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, access);
  localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function clearStoredSession(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function formatErrorPayload(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.detail === "string") return obj.detail;
  if (typeof obj.message === "string") return obj.message;
  if (Array.isArray(obj.non_field_errors) && obj.non_field_errors.length > 0) {
    return String(obj.non_field_errors[0]);
  }
  const entries = Object.entries(obj);
  if (entries.length > 0) {
    const [field, val] = entries[0];
    if (Array.isArray(val) && val.length > 0) {
      return `${field}: ${String(val[0])}`;
    }
    if (typeof val === "string") {
      return `${field}: ${val}`;
    }
  }
  return fallback;
}

async function tryRefreshAccessToken(): Promise<string | null> {
  const { refresh } = getStoredTokens();
  if (!refresh) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access: string; user?: User };
    localStorage.setItem(ACCESS_TOKEN_KEY, data.access);
    if (data.user) {
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    }
    return data.access;
  } catch {
    return null;
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  authRequired = true
): Promise<T> {
  const makeRequest = async (token: string | null) => {
    const headers = new Headers(options.headers);
    if (!headers.has("Content-Type") && options.body) {
      headers.set("Content-Type", "application/json");
    }
    if (authRequired && token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  };

  let { access } = getStoredTokens();
  let res = await makeRequest(access);

  if (authRequired && res.status === 401) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      access = refreshed;
      res = await makeRequest(access);
    } else {
      clearStoredSession();
      window.dispatchEvent(new CustomEvent("wms:auth-expired"));
    }
  }

  if (res.status === 204) {
    return undefined as T;
  }

  let body: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { detail: text };
    }
  }

  if (!res.ok) {
    const message = formatErrorPayload(body, `Request failed (${res.status})`);
    throw new ApiError(message, res.status);
  }

  return body as T;
}

export const api = {
  login: async (username: string, password: string) => {
    const data = await apiRequest<{ access: string; refresh: string; user: User }>(
      "/api/auth/login/",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
      false
    );
    setStoredSession(data.access, data.refresh, data.user);
    return data;
  },

  me: () => apiRequest<User>("/api/auth/me/"),

  getWarehouseMap: () => apiRequest<WarehouseMapResponse>("/api/warehouse/map/"),

  loadPallet: (payload: LoadPalletPayload) =>
    apiRequest<OperationResponse>("/api/warehouse/load/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  unloadPallet: (location_code: string) =>
    apiRequest<OperationResponse>("/api/warehouse/unload/", {
      method: "POST",
      body: JSON.stringify({ location_code }),
    }),

  getShuttleStatus: () => apiRequest<ShuttleStatus>("/api/shuttle/"),

  getAuditorDashboard: () =>
    apiRequest<AuditorDashboardResponse>("/api/auditor/dashboard/"),

  listUsers: () => apiRequest<User[]>("/api/users/"),

  createUser: (payload: { username: string; password: string; role: Role }) =>
    apiRequest<User>("/api/users/", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateUser: (id: number, payload: { role?: Role; is_active?: boolean }) =>
    apiRequest<User>(`/api/users/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  resetUserPassword: (id: number, password: string) =>
    apiRequest<{ detail: string; user: User }>(`/api/users/${id}/reset-password/`, {
      method: "POST",
      body: JSON.stringify({ password }),
    }),

  deleteUser: (id: number) =>
    apiRequest<void>(`/api/users/${id}/`, {
      method: "DELETE",
    }),
};
