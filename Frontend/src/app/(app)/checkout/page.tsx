"use client";

import { useRouter } from "next/navigation";
import { Check, Crown, QrCode, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCheckout } from "@/hooks/use-checkout";
import { checkoutKey, type StoredCheckout } from "@/hooks/use-payment-watch";
import { useProfile } from "@/hooks/use-profile";
import { useToast } from "@/hooks/use-toast";
import { errorMessageFor } from "@/lib/error-messages";
import { formatDate, formatVnd } from "@/lib/utils";
import { api, ClientApiError } from "@/lib/api-client";
import { PLAN, VIP_PERKS, type CheckoutResponse, type UserProfile } from "@/types/api";

export default function CheckoutPage() {
  const router = useRouter();
  const toast = useToast();
  const checkout = useCheckout();
  const { data: profile } = useProfile();
  const renewing = Boolean(profile?.is_vip && profile.vip_expired_at);

  async function handleCheckout() {
    try {
      // The VIP expiry before paying: the result page waits for it to move,
      // so a renewal is not taken as paid before any money is sent.
      const before = await api.get<UserProfile>("/api/users/me");
      const result: CheckoutResponse = await checkout.mutateAsync(PLAN.code);
      // No GET /payments/{id} exists on the backend (ER diagram dropped
      // it) — the result page can't re-fetch, so it's handed the QR
      // payload directly via sessionStorage and reads it back.
      const order: StoredCheckout = { ...result, vip_before: before.vip_expired_at };
      sessionStorage.setItem(checkoutKey(result.transaction_id), JSON.stringify(order));
      router.push(`/checkout/result?tx=${result.transaction_id}`);
    } catch (err) {
      toast.error(err instanceof ClientApiError ? errorMessageFor(err.code) : "Đã có lỗi xảy ra.");
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-8">
      <div className="animate-rise-in space-y-2 text-center">
        <h1 className="text-h1 text-text">{renewing ? "Gia hạn VIP" : "Nâng cấp VIP"}</h1>
        <p className="text-body-lg text-text-muted">
          {renewing && profile?.vip_expired_at
            ? `Gói hiện tại còn hạn đến ${formatDate(profile.vip_expired_at)}. Thời hạn mới đến ${formatDate(renewedUntil(profile.vip_expired_at))}.`
            : "Mở khoá toàn bộ bài học và trắc nghiệm."}
        </p>
      </div>

      <section
        aria-label="Gói VIP"
        className="animate-plop relative overflow-hidden rounded-xl bg-gradient-to-b from-secondary-soft to-secondary p-6 text-secondary-foreground clay-fill sm:p-8"
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -left-10 -top-10 size-40 rounded-full bg-white/30"
        />
        <span
          aria-hidden
          className="animate-float pointer-events-none absolute -right-4 top-16 size-14 rounded-md bg-clay-bubblegum [--r:18deg]"
        />
        <div className="relative flex flex-col items-center text-center">
          <span className="animate-float flex size-24 items-center justify-center rounded-xl bg-surface shadow-md [--r:-8deg]">
            <Crown className="size-14 fill-secondary text-warning" strokeWidth={2} aria-hidden />
          </span>
          <p className="mt-5 font-display text-xl font-bold">Gói VIP</p>
          <p className="tabular font-display text-[56px] font-extrabold leading-none tracking-[-0.02em] sm:text-[64px]">
            {formatVnd(PLAN.amount)}
          </p>
          <p className="mt-2 text-body-lg font-bold opacity-80">
            cho {PLAN.duration_days} ngày sử dụng
          </p>
        </div>

        <ul className="relative mt-7 space-y-3 rounded-lg bg-surface/85 p-5 text-text shadow-sm">
          {VIP_PERKS.map((perk) => (
            <li key={perk} className="flex items-center gap-3 text-body">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground">
                <Check className="size-4" strokeWidth={3.5} aria-hidden />
              </span>
              {perk}
            </li>
          ))}
        </ul>

        <Button
          size="lg"
          className="relative mt-6 w-full"
          loading={checkout.isPending}
          onClick={handleCheckout}
        >
          <QrCode className="size-5" strokeWidth={2.5} aria-hidden />
          Thanh toán qua chuyển khoản
        </Button>
      </section>

      <p className="flex items-center justify-center gap-2 text-body-sm font-bold text-text-muted">
        <ShieldCheck className="size-5 text-success" strokeWidth={2.5} aria-hidden />
        Xác nhận tự động qua chuyển khoản ngân hàng (SePay)
      </p>
    </div>
  );
}

// The account service adds the plan to the current expiry while it is still
// running, and to today once it has lapsed.
function renewedUntil(expiry: string): string {
  const from = Math.max(Date.parse(expiry), Date.now());
  return new Date(from + PLAN.duration_days * 86_400_000).toISOString();
}
