import * as React from "react";
import { Crown } from "lucide-react";
import { cn } from "@/lib/utils";

const VARIANT_CLASSES: Record<string, string> = {
  neutral: "bg-surface-2 text-text-muted",
  mint: "bg-clay-mint/15 text-success",
  tangerine: "bg-clay-tangerine/15 text-warning",
  bubblegum: "bg-clay-bubblegum/15 text-danger",
  success: "bg-success/10 text-success",
  danger: "bg-danger/10 text-danger",
  warning: "bg-warning/10 text-warning",
  info: "bg-info/10 text-info",
  primary: "bg-primary/10 text-primary",
};

export function Badge({
  className,
  variant = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: keyof typeof VARIANT_CLASSES }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-caption",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}

// design-system.md §8: "VIP badge = secondary gradient + crown icon, not a
// plain badge."
export function VipBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-caption font-extrabold text-secondary-foreground",
        "bg-gradient-to-b from-secondary-soft to-secondary clay-fill",
        className,
      )}
    >
      <Crown className="size-3.5" strokeWidth={2.5} aria-hidden />
      VIP
    </span>
  );
}
