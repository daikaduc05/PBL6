"use client";

import type { ApiError } from "@/types/api";

export class ClientApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function throwFor(res: Response): Promise<never> {
  let parsed: ApiError | null = null;
  try {
    parsed = (await res.json()) as ApiError;
  } catch {
    // non-JSON error body — fall through to the generic message below
  }
  throw new ClientApiError(
    res.status,
    parsed?.error.code ?? "UNKNOWN",
    parsed?.error.message ?? res.statusText,
  );
}

let refreshing: Promise<boolean> | null = null;
let refreshedAt = -1;

/** Renews the session for a request sent at `startedAt`. A refresh token
 * works only once and a failed refresh signs the user out, so requests that
 * fail together must share one refresh. */
async function refreshSession(startedAt: number): Promise<boolean> {
  if (refreshedAt >= startedAt) return true;
  refreshing ??= fetch("/api/auth/refresh", { method: "POST" })
    .then((res) => {
      if (res.ok) refreshedAt = performance.now();
      return res.ok;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Renews the session now, sharing a refresh that is already under way: for
 * when the access token is known to be out of date (an account that has just
 * become VIP). */
export function renewSession(): Promise<boolean> {
  return refreshSession(performance.now());
}

/** Calls this app's own /api/* route handlers (same-origin, cookies sent
 * automatically) — never the backend services directly (frontend.md §6:
 * "No inline fetch in a component — go through api-client"). On a 401,
 * tries /api/auth/refresh once and retries the original request
 * (frontend.md §5 point 4); a second failure propagates so the caller can
 * redirect to /login. On a 403 too: roles and VIP are written into the
 * access token, so someone who has just become VIP is refused until it is
 * renewed. */
async function send(path: string, init: RequestInit = {}, isRetry = false): Promise<Response> {
  const startedAt = performance.now();
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });

  if ((res.status === 401 || res.status === 403) && !isRetry && path !== "/api/auth/refresh") {
    if (await refreshSession(startedAt)) return send(path, init, true);
  }

  if (!res.ok) return throwFor(res);
  return res;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await send(path, init);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  /** POST whose answer arrives piece by piece. */
  stream: async (path: string, body: unknown, signal: AbortSignal) => {
    const res = await send(path, { method: "POST", body: JSON.stringify(body), signal });
    if (!res.body) throw new ClientApiError(res.status, "UNKNOWN", "Empty response");
    return res.body;
  },
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
