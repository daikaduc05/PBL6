import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { api } from "@/lib/api-client";
import AdminUsersPage from "./page";

vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn(), patch: vi.fn(), post: vi.fn() } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

const editor = {
  id: "e1",
  full_name: "Lan Biên Tập",
  email: "lan@vidu.com",
  created_at: "2026-12-01T00:00:00Z",
};

async function openEditors(status: string) {
  vi.mocked(api.patch).mockReset().mockResolvedValue({});
  vi.mocked(api.get).mockImplementation(async (path: string) =>
    path === "/api/admin/editors"
      ? [{ ...editor, status }]
      : { items: [], total: 0, page: 1, size: 20 },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdminUsersPage />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("tab", { name: /Biên tập viên/ }));
}

it("locks an editor through the editors endpoint, with the reason", async () => {
  await openEditors("ACTIVE");
  fireEvent.click(await screen.findByRole("button", { name: "Khóa" }));
  fireEvent.change(screen.getByLabelText(/Lý do khóa/), { target: { value: "Nghỉ việc" } });
  fireEvent.click(screen.getByRole("button", { name: "Khóa tài khoản" }));
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith("/api/admin/editors/e1/status", {
      status: "LOCKED",
      reason: "Nghỉ việc",
    }),
  );
});

it("unlocks a locked editor", async () => {
  await openEditors("LOCKED");
  fireEvent.click(await screen.findByRole("button", { name: "Mở khóa" }));
  fireEvent.click(screen.getByRole("button", { name: "Mở khóa ngay" }));
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith("/api/admin/editors/e1/status", {
      status: "ACTIVE",
      reason: undefined,
    }),
  );
});
