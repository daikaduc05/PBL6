import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, renewSession } from "@/lib/api-client";
import type { CheckoutResponse, UserProfile } from "@/types/api";

/** What /checkout hands /checkout/result through sessionStorage: the QR
 * payload, plus the VIP expiry from before the order. */
export interface StoredCheckout extends CheckoutResponse {
  /** Null for someone who was not VIP. Missing in orders made before this
   * field existed, which are then judged by is_vip alone. */
  vip_before?: string | null;
}

export const checkoutKey = (transactionId: string) => `pbl6_checkout_${transactionId}`;

/** The payment has landed once the VIP expiry has moved. Checking is_vip
 * alone would call a renewal paid at once, before any money was sent, since
 * someone renewing is VIP already. */
export function isPaid(profile: UserProfile | undefined, vipBefore: string | null | undefined) {
  return Boolean(
    profile?.is_vip && profile.vip_expired_at && profile.vip_expired_at !== (vipBefore ?? null),
  );
}

const FAST_MS = 3_000;
const SLOW_MS = 10_000;
/** Most transfers land within minutes; after that, ask less often. */
const FAST_FOR_MS = 10 * 60_000;

/** Watches GET /users/me until the payment has been granted, with no time
 * limit, so the success screen appears by itself once the transfer lands
 * (webhook -> outbox -> relay -> account's consumer moves the expiry).
 * While the tab is hidden it waits, and checks again as soon as the tab is
 * back in front. */
export function usePaymentWatch(order: StoredCheckout | null) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const startedAt = React.useRef(Date.now());

  const query = useQuery({
    queryKey: ["profile", "payment-watch", order?.transaction_id],
    queryFn: () => api.get<UserProfile>("/api/users/me"),
    enabled: order !== null,
    refetchInterval: (q) => {
      if (order && isPaid(q.state.data, order.vip_before)) return false;
      return Date.now() - startedAt.current < FAST_FOR_MS ? FAST_MS : SLOW_MS;
    },
    refetchOnWindowFocus: "always",
  });

  const paid = order !== null && isPaid(query.data, order.vip_before);

  React.useEffect(() => {
    if (!paid) return;
    // The access token still says "normal": renew it so VIP lessons open at
    // once, then redraw what shows VIP — the header and Leo come from the
    // server layout, the rest from the cached profile.
    void renewSession().finally(() => {
      router.refresh();
      void queryClient.invalidateQueries({ queryKey: ["profile"], exact: true });
    });
  }, [paid, queryClient, router]);

  return { ...query, paid };
}
