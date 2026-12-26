"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUnreadCount } from "@/hooks/use-notifications";

/** Split out of Header so the query lives in a component that only renders
 * for a signed-in user — Header itself is also used on the public home page,
 * where asking /api/notifications would just earn a 401 on every visit. */
export function NotificationBell() {
  const { data: unreadCount = 0 } = useUnreadCount();

  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className="rounded-full text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
    >
      <Link
        href="/notifications"
        className="group relative"
        aria-label={unreadCount > 0 ? `Thông báo, ${unreadCount} chưa đọc` : "Thông báo"}
      >
        <Bell
          className="size-6 origin-top group-hover:animate-wiggle"
          strokeWidth={2.25}
          aria-hidden
        />
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="tabular absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-danger-foreground ring-2 ring-primary animate-pop"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Link>
    </Button>
  );
}
