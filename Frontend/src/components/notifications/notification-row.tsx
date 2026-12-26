"use client";

import {
  Bell,
  BookOpen,
  Check,
  CreditCard,
  Lock,
  LockOpen,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn, formatDate } from "@/lib/utils";
import type { NotificationItem, NotificationType } from "@/types/api";

// Keyed on `type`, never on `title`: the title is display copy the backend
// may reword at any time, and an icon rule matching its text would break
// silently when it does. That is exactly why the type column exists.
const ICONS: Record<NotificationType, LucideIcon> = {
  STUDY_REMINDER: Bell,
  PAYMENT_SUCCEEDED: CreditCard,
  VIP_EXPIRED: CreditCard,
  ACCOUNT_LOCKED: Lock,
  ACCOUNT_UNLOCKED: LockOpen,
  LESSON_PUBLISHED: BookOpen,
};

// Each kind gets its own clay tile so the list scans by colour + icon.
const ICON_TONES: Record<NotificationType, string> = {
  STUDY_REMINDER: "bg-primary text-primary-foreground",
  PAYMENT_SUCCEEDED: "bg-secondary text-secondary-foreground",
  VIP_EXPIRED: "bg-clay-tangerine text-text",
  ACCOUNT_LOCKED: "bg-danger text-danger-foreground",
  ACCOUNT_UNLOCKED: "bg-clay-mint text-text",
  LESSON_PUBLISHED: "bg-clay-sky text-text",
};

/** Time-of-day matters for a study reminder ("đã đến giờ học"), so this
 * shows the clock as well — formatDate alone would render every reminder in
 * a day as the same string. */
function formatWhen(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm} ${formatDate(iso)}`;
}

export function NotificationRow({
  item,
  onMarkRead,
  onDelete,
  busy = false,
}: {
  item: NotificationItem;
  onMarkRead: (id: string) => void;
  onDelete: (id: string) => void;
  busy?: boolean;
}) {
  const Icon = ICONS[item.type] ?? Bell;
  const tone = ICON_TONES[item.type] ?? "text-text-muted";

  return (
    <li
      className={cn(
        "animate-plop flex gap-4 rounded-lg p-4 sm:p-5",
        item.is_read ? "bg-surface shadow-sm" : "bg-surface shadow-md ring-[3px] ring-primary/25",
      )}
    >
      <span
        className={cn(
          "flex size-12 shrink-0 -rotate-6 items-center justify-center rounded-md clay-fill",
          tone,
        )}
      >
        <Icon className="size-6" strokeWidth={2.25} aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <h3
            className={cn(
              "font-display text-[19px] leading-snug text-text",
              item.is_read ? "font-semibold" : "font-bold",
            )}
          >
            {item.title}
          </h3>
          {!item.is_read && (
            <span className="mt-1 shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-extrabold text-primary-foreground">
              Mới
            </span>
          )}
        </div>
        <p className="mt-1 text-body text-text-muted">{item.content}</p>
        <time
          className="tabular mt-2 block text-body-sm font-bold text-text-muted"
          dateTime={item.created_at}
        >
          {formatWhen(item.created_at)}
        </time>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-start">
        {busy ? (
          <Spinner className="m-3 size-5" />
        ) : (
          <>
            {!item.is_read && (
              <Button variant="outline" size="sm" onClick={() => onMarkRead(item.id)}>
                <Check className="size-4" strokeWidth={3} aria-hidden />
                <span className="hidden sm:inline">Đã đọc</span>
                <span className="sr-only sm:hidden">Đánh dấu đã đọc</span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full hover:bg-danger/10 hover:text-danger"
              aria-label={`Xoá thông báo: ${item.title}`}
              onClick={() => onDelete(item.id)}
            >
              <Trash2 className="size-5" strokeWidth={2.25} aria-hidden />
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
