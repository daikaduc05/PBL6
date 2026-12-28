import { describe, expect, it } from "vitest";
import { isPaid } from "@/hooks/use-payment-watch";
import type { UserProfile } from "@/types/api";

const profile = (is_vip: boolean, vip_expired_at: string | null): UserProfile =>
  ({ is_vip, vip_expired_at }) as UserProfile;

describe("isPaid", () => {
  it("waits for a first purchase until the account is VIP", () => {
    expect(isPaid(profile(false, null), null)).toBe(false);
    expect(isPaid(profile(true, "2027-01-27T00:00:00Z"), null)).toBe(true);
  });

  it("does not take a renewal as paid before the expiry moves", () => {
    const before = "2027-01-10T00:00:00Z";
    expect(isPaid(profile(true, before), before)).toBe(false);
    expect(isPaid(profile(true, "2027-02-09T00:00:00Z"), before)).toBe(true);
  });

  it("judges orders stored before vip_before existed by VIP alone", () => {
    expect(isPaid(profile(true, "2027-01-27T00:00:00Z"), undefined)).toBe(true);
    expect(isPaid(profile(false, null), undefined)).toBe(false);
  });
});
