import { NextRequest, NextResponse } from "next/server";
import { accountApi, backendErrorResponse } from "@/lib/backend-client";
import { isMobileClient, tokenPairToCookies } from "@/lib/session";
import type { TokenPair } from "@/types/api";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const tokens = await accountApi.post<TokenPair>("/auth/login", body);
    // Mobile app keeps the pair in its secure store; the web gets cookies.
    if (isMobileClient(req)) return NextResponse.json(tokens);
    const res = NextResponse.json({ ok: true });
    for (const c of tokenPairToCookies(tokens)) res.cookies.set(c.name, c.value, c.options);
    return res;
  } catch (err) {
    return backendErrorResponse(err);
  }
}
