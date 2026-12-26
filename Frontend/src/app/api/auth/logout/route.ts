import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { accountApi } from "@/lib/backend-client";
import { ACCESS_COOKIE, REFRESH_COOKIE, isMobileClient } from "@/lib/session";

async function readRefreshToken(req: NextRequest): Promise<string | undefined> {
  if (isMobileClient(req)) {
    try {
      const body = (await req.json()) as { refresh_token?: unknown };
      return typeof body.refresh_token === "string" ? body.refresh_token : undefined;
    } catch {
      return undefined;
    }
  }
  return (await cookies()).get(REFRESH_COOKIE)?.value;
}

export async function POST(req: NextRequest) {
  const refreshToken = await readRefreshToken(req);

  // Best-effort: revoke server-side if we still have a refresh token, but
  // clear the browser's cookies regardless — the user must be able to log
  // out locally even if the backend is unreachable.
  if (refreshToken) {
    try {
      await accountApi.post("/auth/logout", { refresh_token: refreshToken });
    } catch {
      // ignored — see comment above
    }
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ACCESS_COOKIE);
  res.cookies.delete(REFRESH_COOKIE);
  return res;
}
