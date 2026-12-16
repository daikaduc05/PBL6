import { NextRequest } from "next/server";

const GATEWAY_BASE =
  (process.env.GATEWAY_URL ?? "http://localhost:8000").replace(/\/$/, "") + "/api/v1";
const BACKEND_TIMEOUT_MS = Number(process.env.BACKEND_TIMEOUT_MS ?? "8000");

/** Forwards incoming SePay webhook calls (preserving the raw body and HMAC
 * signature headers) to the API gateway, which routes them to
 * payment-service — so one tunnel pointing at this app (:3000) also
 * delivers webhooks. The raw body is passed through untouched: re-encoding
 * it would break the signature. */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-sepay-signature": req.headers.get("x-sepay-signature") ?? "",
    "x-sepay-timestamp": req.headers.get("x-sepay-timestamp") ?? "",
  };
  const clientIp = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for");
  if (clientIp) headers["X-Forwarded-For"] = clientIp;

  try {
    const res = await fetch(`${GATEWAY_BASE}/payments/webhook/sepay`, {
      method: "POST",
      headers,
      body: rawBody,
      cache: "no-store",
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
    });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Không thể chuyển tiếp webhook thanh toán.",
          details: null,
          request_id: "",
        },
      },
      { status: 503 },
    );
  }
}
