import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CheckoutResultPage from "@/app/(app)/checkout/result/page";
import { checkoutKey, type StoredCheckout } from "@/hooks/use-payment-watch";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("tx=t1"),
  useRouter: () => ({ refresh }),
}));

const order: StoredCheckout = {
  transaction_id: "t1",
  status: "PENDING",
  qr_code_url: "https://example.com/qr.png",
  transfer_content: "SEVQR VIPt1",
  amount: "5000",
  bank_account_number: "123",
  bank_code: "MB",
  vip_before: null,
};

/** /api/users/me answers each in turn, then keeps giving the last one. */
function profileAnswers(...answers: { is_vip: boolean; vip_expired_at: string | null }[]) {
  let call = 0;
  return vi.fn(async (path: string) => {
    if (path === "/api/auth/refresh") return Response.json({ ok: true });
    const a = answers[Math.min(call++, answers.length - 1)]!;
    return Response.json({ id: "u1", full_name: "A", ...a });
  });
}

function show() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <CheckoutResultPage />
    </QueryClientProvider>,
  );
}

describe("checkout result", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    refresh.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it("shows success by itself once the payment lands, however long it takes", async () => {
    sessionStorage.setItem(checkoutKey("t1"), JSON.stringify(order));
    const notYet = { is_vip: false, vip_expired_at: null };
    // Fifteen answers of "not yet" (45s), well past the old 10s window.
    const fetchMock = profileAnswers(...Array(15).fill(notYet), {
      is_vip: true,
      vip_expired_at: "2027-01-27T00:00:00Z",
    });
    vi.stubGlobal("fetch", fetchMock);
    show();

    expect(await screen.findByText(/Đang chờ xác nhận thanh toán/)).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(15 * 3_000);
    expect(await screen.findByText("Bạn đã là VIP!")).toBeInTheDocument();
    // The session is renewed and the server layout redrawn, without a reload.
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/refresh", { method: "POST" });
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps showing the QR to someone renewing until the expiry moves", async () => {
    const before = "2027-01-10T00:00:00Z";
    sessionStorage.setItem(checkoutKey("t1"), JSON.stringify({ ...order, vip_before: before }));
    vi.stubGlobal(
      "fetch",
      profileAnswers(
        { is_vip: true, vip_expired_at: before },
        { is_vip: true, vip_expired_at: before },
        { is_vip: true, vip_expired_at: "2027-02-09T00:00:00Z" },
      ),
    );
    show();

    await vi.advanceTimersByTimeAsync(3_000);
    expect(screen.queryByText("Bạn đã là VIP!")).not.toBeInTheDocument();
    expect(screen.getByAltText("Mã QR thanh toán VietQR")).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await screen.findByText("Bạn đã là VIP!")).toBeInTheDocument();
  });
});
