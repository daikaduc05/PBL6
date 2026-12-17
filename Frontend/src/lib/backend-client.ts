import "server-only";

import type { ApiError } from "@/types/api";
import { breakerFor, isServiceFailure } from "@/lib/circuit-breaker";
import { getSession, type SessionUser } from "@/lib/session";

const ACCOUNT_BASE = process.env.ACCOUNT_SERVICE_URL ?? "http://localhost:8001/api/v1";
const CONTENT_BASE = process.env.CONTENT_SERVICE_URL ?? "http://localhost:8002/api/v1";
const LEARNING_BASE = process.env.LEARNING_SERVICE_URL ?? "http://localhost:8003/api/v1";
const PAYMENT_BASE = process.env.PAYMENT_SERVICE_URL ?? "http://localhost:8004/api/v1";
const NOTIFICATION_BASE = process.env.NOTIFICATION_SERVICE_URL ?? "http://localhost:8005/api/v1";
const INTERNAL_API_SECRET =
  process.env.INTERNAL_API_SECRET ??
  (process.env.NODE_ENV === "production" ? "" : "pbl6-internal-gateway-secret");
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
}

/** Server-only fetch wrapper for calling account/payment directly — this
 * app's route handlers stand in for the not-yet-built gateway (T08/T09),
 * so THEY are what forwards X-User-Id/X-User-Roles (backend.md §7),
 * exactly like a gateway would. Never call this from a Client Component. */
async function call<T>(base: string, path: string, opts: CallOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Internal-Secret": INTERNAL_API_SECRET,
  };
  if (opts.user) {
    headers["X-User-Id"] = opts.user.userId;
    headers["X-User-Roles"] = opts.user.roles.join(",");
    headers["X-User-Tier"] = opts.user.tier;
  }
  if (opts.accessToken) {
    headers.Authorization = `Bearer ${opts.accessToken}`;
  }

  // One circuit breaker per backend service: once a service has failed
  // repeatedly, answer 503 at once instead of making every request wait for
  // the timeout of a service that is already down.
  const breaker = breakerFor(base);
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
    res = await fetch(`${base}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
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

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const accountApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>(ACCOUNT_BASE, path, opts),
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(ACCOUNT_BASE, path, { ...opts, method: "POST", body }),
  put: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(ACCOUNT_BASE, path, { ...opts, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(ACCOUNT_BASE, path, { ...opts, method: "PATCH", body }),
};

export const contentApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>(CONTENT_BASE, path, opts),
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(CONTENT_BASE, path, { ...opts, method: "POST", body }),
  put: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(CONTENT_BASE, path, { ...opts, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(CONTENT_BASE, path, { ...opts, method: "PATCH", body }),
  delete: <T>(path: string, opts?: CallOptions) =>
    call<T>(CONTENT_BASE, path, { ...opts, method: "DELETE" }),
};

export const learningApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>(LEARNING_BASE, path, opts),
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(LEARNING_BASE, path, { ...opts, method: "POST", body }),
  delete: <T>(path: string, opts?: CallOptions) =>
    call<T>(LEARNING_BASE, path, { ...opts, method: "DELETE" }),
};

export const paymentApi = {
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(PAYMENT_BASE, path, { ...opts, method: "POST", body }),
};

export const notificationApi = {
  get: <T>(path: string, opts?: CallOptions) => call<T>(NOTIFICATION_BASE, path, opts),
  put: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(NOTIFICATION_BASE, path, { ...opts, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    call<T>(NOTIFICATION_BASE, path, { ...opts, method: "PATCH", body }),
  del: <T>(path: string, opts?: CallOptions) =>
    call<T>(NOTIFICATION_BASE, path, { ...opts, method: "DELETE" }),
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
