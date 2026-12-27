import type { NextRequest } from "next/server";
import { backendErrorResponse, requireSession, streamFromBackend } from "@/lib/backend-client";

export async function POST(req: NextRequest) {
  const { user, unauthorized } = await requireSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await req.json();
    const upstream = await streamFromBackend("/me/assistant/chat", body, user, req.signal);
    return new Response(upstream.body, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        // no-transform keeps Next and the tunnel from compressing the
        // stream, which would hold the text back until it is complete.
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (err) {
    return backendErrorResponse(err);
  }
}
