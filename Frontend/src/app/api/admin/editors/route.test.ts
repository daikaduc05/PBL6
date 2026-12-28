// @vitest-environment node
import { expect, it, vi } from "vitest";

import { accountApi } from "@/lib/backend-client";
import { GET } from "./route";

vi.mock("@/lib/session", () => ({ getSession: async () => ({ userId: "a", roles: ["ADMIN"] }) }));
vi.mock("@/lib/backend-client", () => ({
  accountApi: { get: vi.fn() },
  backendErrorResponse: vi.fn(),
}));

it("answers the list the admin page maps over, not the backend's page object", async () => {
  const editor = { id: "e1", full_name: "Biên tập" };
  vi.mocked(accountApi.get).mockResolvedValue({ items: [editor], total: 1, page: 1, size: 100 });
  expect(await (await GET()).json()).toEqual([editor]);
});
