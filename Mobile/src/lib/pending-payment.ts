import * as SecureStore from "expo-secure-store";
import * as React from "react";
import type { CheckoutResponse, UserProfile } from "@/types/api";

/**
 * The VIP order the user is paying for, kept on the device.
 *
 * Paying means leaving for a banking app, often for minutes. Android may kill
 * the app meanwhile, and the order then lived only in the checkout screen's
 * state, so nothing was left watching for the payment when the user came back.
 */
export interface PendingPayment {
  tx: CheckoutResponse;
  userId: string;
  /** vip_expired_at when the order was made: a renewal moves it, a new VIP sets it. */
  vipBefore: string | null;
  createdAt: number;
  /** Set once the payment has landed, until the user leaves the success screen. */
  paid?: boolean;
}

const KEY = "pending_vip_payment";
// A transfer made a day later is still credited, but by then the screen is
// stale: the user sees their VIP state on the profile instead.
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

let current: PendingPayment | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

async function load() {
  if (loaded) return;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const p = raw ? (JSON.parse(raw) as PendingPayment) : null;
    current = p && Date.now() - p.createdAt < MAX_AGE_MS ? p : null;
  } catch {
    current = null;
  }
  loaded = true;
  emit();
}

export async function setPendingPayment(p: PendingPayment | null) {
  current = p;
  loaded = true;
  emit();
  try {
    if (p) await SecureStore.setItemAsync(KEY, JSON.stringify(p));
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Storage is a best effort: the in-memory copy still drives this session.
  }
}

/** The pending order of the signed-in user, or null (also while loading). */
export function usePendingPayment(userId: string | undefined): PendingPayment | null {
  const p = React.useSyncExternalStore(
    (l) => {
      listeners.add(l);
      void load();
      return () => listeners.delete(l);
    },
    () => current,
  );
  return p && userId && p.userId === userId ? p : null;
}

export function isPaid(profile: UserProfile | undefined, p: PendingPayment): boolean {
  return Boolean(profile?.is_vip && profile.vip_expired_at && profile.vip_expired_at !== p.vipBefore);
}
