import "server-only";

import { headers as requestHeaders } from "next/headers";
import type { ApiError } from "@/types/api";
import { breakerFor, isServiceFailure } from "@/lib/circuit-breaker";
import { getSession, type SessionUser } from "@/lib/session";

// Every backend call goes through the API gateway (Backend/services/gateway).
// It verifies the access token, applies RBAC and rate limiting, and is the
// only thing that tells a service who the caller is — this app no longer
// knows the services' addresses or the internal secret.
const GATEWAY_BASE =
  (process.env.GATEWAY_URL ?? "http://localhost:8000").replace(/\/$/, "") + "/api/v1";
const STREAM_TIMEOUT_MS = 120_000;
const BACKEND_TIMEOUT_MS = Number(process.env.BACKEND_TIMEOUT_MS ?? "8000");

export class BackendError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

interface CallOptions {
  method?: string;
  body?: unknown;
  user?: SessionUser | null;
  /** Caller already has the raw bearer token (e.g. straight after login,
   * before a session cookie exists yet) — used instead of `user` when set. */
  accessToken?: string;
  /** Replaces the default timeout; also ends the call when it aborts. */
  signal?: AbortSignal;
}

/** The browser's address, so the gateway rate-limits per visitor rather
 * than per BFF container. Cloudflare's tunnel sets CF-Connecting-IP and
 * overwrites any value a client sends; otherwise pass on X-Forwarded-For
 * and let the gateway pick the right hop. Null outside a request (build). */
async function forwardedFor(): Promise<string | null> {
  try {
    const incoming = await requestHeaders();
    return (
      incoming.get("cf-connecting-ip") ??
      incoming.get("x-forwarded-for") ??
      incoming.get("x-real-ip")
    );
  } catch {
    return null;
  }
}

/** Server-only fetch wrapper for calling the backend through the gateway.
 * Never call this from a Client Component. */
async function call<T>(service: string, path: string, opts: CallOptions = {}): Promise<T> {
  const res = await send(service, path, opts);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

async function send(service: string, path: string, opts: CallOptions): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = opts.accessToken ?? opts.user?.accessToken;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const clientIp = await forwardedFor();
  if (clientIp) {
    headers["X-Forwarded-For"] = clientIp;
  }

  // One circuit breaker per backend service, even though every call goes to
  // the gateway: one failing service must not trip calls to the others.
  // Once a service has failed repeatedly, answer 503 at once instead of
  // making every request wait for the timeout of a service that is down.
  const breaker = breakerFor(service);
  try {
    breaker.beforeCall();
  } catch {
    throw new BackendError(
      503,
      "SERVICE_UNAVAILABLE",
      "Dịch vụ đang tạm ngưng, hệ thống sẽ tự thử lại sau ít giây.",
    );
  }

  let res: Response;
  try {
    res = await fetch(`${GATEWAY_BASE}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      signal: opts.signal ?? AbortSignal.timeout(BACKEND_TIMEOUT_MS),
    });
  } catch (err) {
    breaker.onFailure();
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new BackendError(
        504,
        "GATEWAY_TIMEOUT",
        "Dịch vụ phản hồi quá thời gian quy định. Vui lòng thử lại sau.",
      );
    }
    throw new BackendError(
      503,
      "SERVICE_UNAVAILABLE",
      "Không thể kết nối tới dịch vụ xử lý. Vui lòng thử lại sau.",
    );
  }

  if (isServiceFailure(res.status)) breaker.onFailure();
  else breaker.onSuccess();

  if (!res.ok) {
    let parsed: ApiError | null = null;
    try {
      parsed = (await res.json()) as ApiError;
    } catch {
      // non-JSON error body — fall through to the generic message below
    }
    throw new BackendError(
      res.status,
      parsed?.error.code ?? "UNKNOWN",
      parsed?.error.message ?? res.statusText,
    );
  }

  return res;
}

/** An answer that is passed on while it is still being written (the study
 * coach). It has its own breaker, so trouble at the AI provider cannot cut
 * off quizzes and history, which the same service answers. */
export function streamFromBackend(
  path: string,
  body: unknown,
  user: SessionUser,
  browserSignal: AbortSignal,
): Promise<Response> {
  return send("assistant", path, {
    method: "POST",
    body,
    user,
    signal: AbortSignal.any([browserSignal, AbortSignal.timeout(STREAM_TIMEOUT_MS)]),
  });
}

// One wrapper per service keeps call sites readable ("which context owns
// this?"), but they all go to the gateway, which routes by path.
export const accountApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>("account", path, opts),
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("account", path, { ...opts, method: "POST", body }),
  put: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("account", path, { ...opts, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("account", path, { ...opts, method: "PATCH", body }),
};

export const contentApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>("content", path, opts),
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("content", path, { ...opts, method: "POST", body }),
  put: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("content", path, { ...opts, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("content", path, { ...opts, method: "PATCH", body }),
  delete: <T>(path: string, opts?: CallOptions) =>
    call<T>("content", path, { ...opts, method: "DELETE" }),
};

export const learningApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>("learning", path, opts),
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("learning", path, { ...opts, method: "POST", body }),
  put: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("learning", path, { ...opts, method: "PUT", body }),
  delete: <T>(path: string, opts?: CallOptions) =>
    call<T>("learning", path, { ...opts, method: "DELETE" }),
};

export const paymentApi = {
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("payment", path, { ...opts, method: "POST", body }),
};

export const notificationApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>("notification", path, opts),
  put: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("notification", path, { ...opts, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>("notification", path, { ...opts, method: "PATCH", body }),
  del: <T>(path: string, opts?: CallOptions) =>
    call<T>("notification", path, { ...opts, method: "DELETE" }),
};

/** Endpoints the gateway answers itself rather than proxying (T11). */
export const gatewayApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>("gateway", path, opts),
};

const UNAUTHORIZED_BODY = {
  error: { code: "UNAUTHORIZED", message: "Not logged in", details: null, request_id: "" },
};

/** Route handlers that require a session call this first: returns the
 * verified user, or null plus a ready-to-return 401 Response in the same
 * shape the backend itself would send. */
export async function requireSession(): Promise<
  { user: SessionUser; unauthorized: null } | { user: null; unauthorized: Response }
> {
  const user = await getSession();
  if (!user) {
    return { user: null, unauthorized: Response.json(UNAUTHORIZED_BODY, { status: 401 }) };
  }
  return { user, unauthorized: null };
}

/** The whole body of a session-guarded route handler: check the session,
 * run `call`, and turn any BackendError into the shared error envelope.
 *
 * Every handler was repeating those same three steps verbatim, which is the
 * kind of duplication that drifts — one handler forgetting the try/catch
 * leaks a stack trace to the browser instead of the usual {error} shape.
 */
export async function proxyToBackend(
  call: (user: SessionUser) => Promise<unknown>,
): Promise<Response> {
  const { user, unauthorized } = await requireSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await call(user);
    // 204 for a backend call that answered with no content (mark-read,
    // delete) — Response.json(undefined) would send the text "undefined".
    if (body === undefined) return new Response(null, { status: 204 });
    return Response.json(body);
  } catch (err) {
    return backendErrorResponse(err);
  }
}

/** Route handlers call this to turn a BackendError into the same
 * {error: {...}} envelope the real backend would have sent — so the
 * browser-side api-client sees one consistent shape regardless of which
 * layer actually raised the error. */
export function backendErrorResponse(err: unknown) {
  if (err instanceof BackendError) {
    return Response.json(
      { error: { code: err.code, message: err.message, details: null, request_id: "" } },
      { status: err.status },
    );
  }
  if (err instanceof SyntaxError) {
    return Response.json(
      {
        error: {
          code: "BAD_REQUEST",
          message: "Dữ liệu JSON không hợp lệ hoặc để trống.",
          details: null,
          request_id: "",
        },
      },
      { status: 400 },
    );
  }
  return Response.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Đã xảy ra lỗi hệ thống.",
        details: null,
        request_id: "",
      },
    },
    { status: 500 },
  );
}
