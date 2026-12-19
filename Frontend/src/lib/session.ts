import "server-only";

import { cookies, headers } from "next/headers";
import { jwtVerify } from "jose";
import type { TokenPair } from "@/types/api";

const COOKIE_BASE = process.env.SESSION_COOKIE_NAME ?? "pbl6_session";
export const ACCESS_COOKIE = `${COOKIE_BASE}_access`;
export const REFRESH_COOKIE = `${COOKIE_BASE}_refresh`;

// frontend.md §5: tokens are never put in localStorage — a route handler
// writes them as httpOnly/Secure/SameSite=Lax cookies after calling the
// backend. Access cookie expiry tracks the token's own `expires_in`;
// refresh gets a flat 7 days matching Backend's REFRESH_TOKEN_DAYS default
// (account.config.AccountSettings.refresh_token_days).
export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

const REFRESH_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function tokenPairToCookies(tokens: TokenPair) {
  return [
    {
      name: ACCESS_COOKIE,
      value: tokens.access_token,
      options: sessionCookieOptions(tokens.expires_in),
    },
    {
      name: REFRESH_COOKIE,
      value: tokens.refresh_token,
      options: sessionCookieOptions(REFRESH_MAX_AGE_SECONDS),
    },
  ];
}

export interface SessionUser {
  userId: string;
  roles: string[];
  tier: string;
  /** The verified access token itself — forwarded to the API gateway as
   * `Authorization: Bearer`, which re-verifies it and is the one that tells
   * services who the caller is. */
  accessToken: string;
}

function secretKey() {
  const secret = process.env.SESSION_JWT_SECRET;
  if (!secret) throw new Error("SESSION_JWT_SECRET is not set");
  return new TextEncoder().encode(secret);
}

/** Header the mobile app sends so auth routes return the token pair in the
 * response body instead of writing httpOnly cookies (a native app has no
 * cookie jar it can rely on). Web requests never send it. */
export const MOBILE_CLIENT_HEADER = "x-client";

export function isMobileClient(req: Request): boolean {
  return req.headers.get(MOBILE_CLIENT_HEADER) === "mobile";
}

/** Access token for this request: `Authorization: Bearer` (mobile app)
 * first, then the httpOnly cookie (web). */
async function readAccessToken(): Promise<string | undefined> {
  const auth = (await headers()).get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  return (await cookies()).get(ACCESS_COOKIE)?.value;
}

/** Verifies the access token server-side — from the Bearer header for the
 * mobile app or the cookie for the web. Returns null for a missing, expired
 * or tampered token — callers treat that as "not logged in," same as a 401
 * would. This check only drives the UI (redirects, which menu to show);
 * access to data is decided by the API gateway, which verifies the same
 * token again. */
export async function getSession(): Promise<SessionUser | null> {
  const token = await readAccessToken();
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ["HS256"],
    });
    if (payload.type !== "access" || typeof payload.sub !== "string") return null;
    return {
      userId: payload.sub,
      roles: Array.isArray(payload.roles) ? (payload.roles as string[]) : [],
      tier: typeof payload.tier === "string" ? payload.tier : "normal",
      accessToken: token,
    };
  } catch {
    return null;
  }
}
