import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api-client";

/** A server whose access token only says "vip" once it has been renewed. */
let renewed: boolean;
let refreshes: number;
let accountIsVip: boolean;

beforeEach(() => {
  renewed = false;
  refreshes = 0;
  accountIsVip = true;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      // Read when the request is sent, as the cookie would be.
      const allowed = renewed && accountIsVip;
      await new Promise((r) => setTimeout(r, 5));
      if (url === "/api/auth/refresh") {
        refreshes += 1;
        renewed = true;
        return Response.json({ ok: true });
      }
      return allowed
        ? Response.json({ url })
        : Response.json({ error: { code: "FORBIDDEN", message: "VIP" } }, { status: 403 });
    }),
  );
});

describe("api", () => {
  it("lets a new VIP in without signing in again, on one shared refresh", async () => {
    const results = await Promise.all([api.get("/api/a"), api.get("/api/b"), api.post("/api/c")]);
    expect(results).toEqual([{ url: "/api/a" }, { url: "/api/b" }, { url: "/api/c" }]);
    expect(refreshes).toBe(1);
  });

  it("still refuses an account that is not VIP, after one retry", async () => {
    accountIsVip = false;
    await expect(api.get("/api/a")).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(refreshes).toBe(1);
  });
});
