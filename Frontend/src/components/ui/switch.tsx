"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** On/off clay toggle (role="switch"). The knob springs across the track. */
export function Switch({
  id,
  checked,
  onCheckedChange,
  disabled,
  className,
  ...aria
}: {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-9 w-16 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200",
        "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50",
        checked
          ? "bg-success clay-fill"
          : "bg-surface-2 shadow-[inset_0_2px_4px_rgb(30_27_58/0.12)]",
        className,
      )}
      {...aria}
    >
      <span
        aria-hidden
        className={cn(
          "block size-7 rounded-full bg-surface shadow-sm transition-transform duration-300 ease-[var(--ease-spring)]",
          checked ? "translate-x-7" : "translate-x-0",
        )}
      />
    </button>
  );
}
