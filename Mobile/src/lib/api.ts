import * as SecureStore from "expo-secure-store";
import type { ApiErrorBody, TokenPair } from "@/types/api";

/** Origin of the Next.js BFF, e.g. http://192.168.1.10:3000 or the
 * Cloudflare tunnel URL. The app only calls the BFF's /api/* route handlers;
 * the FastAPI services are not reachable from outside the Docker network. */
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://10.0.2.2:3000").replace(
  /\/+$/,
  "",
);

const ACCESS_KEY = "pbl6.access_token";
const REFRESH_KEY = "pbl6.refresh_token";
/** Tells the BFF auth routes to return the token pair in the body. */
const MOBILE_HEADERS = { "X-Client": "mobile" };
const TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

// ---- token storage (Keychain / Keystore) ----------------------------------
let accessToken: string | null = null;
let refreshToken: string | null = null;
let onSessionExpired: (() => void) | null = null;

export async function loadTokens(): Promise<boolean> {
  accessToken = await SecureStore.getItemAsync(ACCESS_KEY);
  refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
  return Boolean(accessToken && refreshToken);
}

export async function saveTokens(t: TokenPair): Promise<void> {
  accessToken = t.access_token;
  refreshToken = t.refresh_token;
  await SecureStore.setItemAsync(ACCESS_KEY, t.access_token);
  await SecureStore.setItemAsync(REFRESH_KEY, t.refresh_token);
}

export async function clearTokens(): Promise<void> {
  accessToken = null;
  refreshToken = null;
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export function getRefreshToken(): string | null {
  return refreshToken;
}

export function setSessionExpiredHandler(fn: (() => void) | null): void {
  onSessionExpired = fn;
}

// ---- low-level fetch ---------------------------------------------------------
async function rawFetch(path: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${API_BASE_URL}${path}`, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
  } finally {
    clearTimeout(timer);
  }
}

async function toError(res: Response): Promise<ApiError> {
  let body: ApiErrorBody | null = null;
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    // non-JSON error body
  }
  return new ApiError(res.status, body?.error?.code ?? "UNKNOWN", body?.error?.message ?? `Lỗi ${res.status}`);
}

// ---- refresh: one in-flight request shared by every caller ------------------
let refreshing: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      if (!refreshToken) return false;
      const res = await rawFetch("/api/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...MOBILE_HEADERS },
        body: JSON.stringify({ refresh_token: refreshToken }),
      }).catch(() => null);
      if (!res || !res.ok) return false;
      await saveTokens((await res.json()) as TokenPair);
      return true;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function request<T>(method: string, path: string, body?: unknown, isRetry = false): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...MOBILE_HEADERS };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const res = await rawFetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && !isRetry && refreshToken && !path.startsWith("/api/auth/")) {
    if (await refreshSession()) return request<T>(method, path, body, true);
    await clearTokens();
    onSessionExpired?.();
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return "Đã xảy ra lỗi. Vui lòng thử lại.";
}
