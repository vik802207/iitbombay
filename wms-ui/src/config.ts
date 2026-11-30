function normalizeBaseUrl(raw?: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  return trimmed.replace(/\/+$/, "");
}

export const API_BASE_URL: string =
  normalizeBaseUrl(__RUNTIME_API_BASE_URL__) ||
  normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL) ||
  normalizeBaseUrl(import.meta.env.REACT_APP_API_BASE_URL) ||
  normalizeBaseUrl(import.meta.env.API_BASE_URL) ||
  "http://127.0.0.1:8000";

export const POLL_INTERVAL_MS = 2500;
