import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { accountApi, backendErrorResponse } from "@/lib/backend-client";
import { ACCESS_COOKIE, REFRESH_COOKIE, isMobileClient, tokenPairToCookies } from "@/lib/session";
import type { TokenPair } from "@/types/api";

/** The mobile app sends its refresh token in the body; the web relies on
 * the httpOnly cookie. */
async function readRefreshToken(req: NextRequest, mobile: boolean): Promise<string | undefined> {
  if (mobile) {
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
  const mobile = isMobileClient(req);
  const refreshToken = await readRefreshToken(req, mobile);
  if (!refreshToken) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "No session", details: null, request_id: "" } },
      { status: 401 },
    );
  }

  try {
    const tokens = await accountApi.post<TokenPair>("/auth/refresh", {
      refresh_token: refreshToken,
    });
    if (mobile) return NextResponse.json(tokens);
    const res = NextResponse.json({ ok: true });
    for (const c of tokenPairToCookies(tokens)) res.cookies.set(c.name, c.value, c.options);
    return res;
  } catch (err) {
    // Refresh token itself is invalid/revoked/expired — clear cookies so
    // the browser doesn't keep retrying with a dead token.
    const errRes = backendErrorResponse(err);
    const out = NextResponse.json(await errRes.json(), { status: errRes.status });
    if (!mobile) {
      out.cookies.delete(ACCESS_COOKIE);
      out.cookies.delete(REFRESH_COOKIE);
    }
    return out;
  }
}
