import { beforeEach, describe, expect, it, vi } from "vitest";

import { contentApi } from "@/lib/backend-client";
import type { SessionUser } from "@/lib/session";
import { fetchAllLessons } from "./all-lessons";

vi.mock("@/lib/backend-client", () => ({ contentApi: { get: vi.fn() } }));

const get = vi.mocked(contentApi.get);
const user = { id: "u1", roles: ["ADMIN"] } as unknown as SessionUser;
const page = (n: number) => ({ items: Array.from({ length: n }, (_, i) => ({ id: String(i) })) });

describe("fetchAllLessons", () => {
  beforeEach(() => get.mockReset());

  it("keeps going past the first 100 lessons", async () => {
    get.mockResolvedValueOnce(page(100)).mockResolvedValueOnce(page(85));
    expect(await fetchAllLessons(user)).toHaveLength(185);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("passes the filters to the backend", async () => {
    get.mockResolvedValueOnce(page(3));
    expect(await fetchAllLessons(user, { status: "pending" })).toHaveLength(3);
    expect(get).toHaveBeenCalledExactlyOnceWith("/lessons?status=pending&page=1&size=100", {
      user,
    });
  });
});
