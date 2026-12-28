import { fetch as streamingFetch } from "expo/fetch";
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
/** Goes up with every successful refresh. A request that failed with a token
 * older than the latest refresh just retries: a refresh token works only
 * once, so requests that fail together must not each spend one. */
let generation = 0;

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
      generation += 1;
      return true;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/** Renews the session for a request sent at `sentAt` (a generation). */
function renewFor(sentAt: number): Promise<boolean> {
  return generation > sentAt ? Promise.resolve(true) : refreshSession();
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...MOBILE_HEADERS };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}

/** What to do about a refused request: "retry" once the session is renewed,
 * or "fail". 401 means the access token is stale; 403 can mean the same for
 * an account that has just become VIP, because the tier is written into the
 * token. A 403 that persists after the renewal is a real refusal. */
async function recover(status: number, path: string, sentAt: number): Promise<"retry" | "fail"> {
  if (!refreshToken || path.startsWith("/api/auth/")) return "fail";
  if (status === 401) {
    if (await renewFor(sentAt)) return "retry";
    await clearTokens();
    onSessionExpired?.();
    return "fail";
  }
  if (status === 403) return (await renewFor(sentAt)) ? "retry" : "fail";
  return "fail";
}

async function request<T>(method: string, path: string, body?: unknown, isRetry = false): Promise<T> {
  const sentAt = generation;
  const res = await rawFetch(path, {
    method,
    headers: authHeaders(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if ((res.status === 401 || res.status === 403) && !isRetry) {
    if ((await recover(res.status, path, sentAt)) === "retry") return request<T>(method, path, body, true);
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** POST that answers with a stream (server-sent events), read as it arrives.
 * React Native's own fetch buffers the whole body, so this uses Expo's. */
export async function postStream(
  path: string,
  body: unknown,
  signal: AbortSignal,
  isRetry = false,
): Promise<ReadableStream<Uint8Array>> {
  const sentAt = generation;
  let res: Awaited<ReturnType<typeof streamingFetch>>;
  try {
    res = await streamingFetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new ApiError(0, "NETWORK_ERROR", "Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
  }
  if ((res.status === 401 || res.status === 403) && !isRetry) {
    if ((await recover(res.status, path, sentAt)) === "retry") return postStream(path, body, signal, true);
  }
  if (!res.ok) throw await toError(res as unknown as Response);
  if (!res.body) throw new ApiError(0, "NETWORK_ERROR", "Máy chủ không gửi câu trả lời.");
  return res.body as ReadableStream<Uint8Array>;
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
