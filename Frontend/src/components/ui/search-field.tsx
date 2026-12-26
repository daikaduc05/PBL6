"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Big clay search well with a clear button. `size="lg"` is the page-level
 * hero search (64px); default sits beside other controls (48px). */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  size = "md",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Accessible name; the placeholder is not one. */
  label: string;
  size?: "md" | "lg";
  className?: string;
}) {
  const lg = size === "lg";
  return (
    <div className={cn("relative", className)}>
      <Search
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-primary",
          lg ? "left-5 size-6" : "left-4 size-5",
        )}
        strokeWidth={2.5}
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className={cn(
          "w-full rounded-lg border-2 border-transparent bg-surface text-text shadow-sm transition-[border-color,box-shadow] placeholder:text-text-muted hover:border-primary/25",
          "focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 [&::-webkit-search-cancel-button]:hidden",
          lg ? "h-16 pl-14 pr-14 text-body-lg" : "h-12 rounded-md pl-12 pr-12 text-body",
        )}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Xoá từ khoá"
          className={cn(
            "clay-press absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full bg-surface-2 text-text-muted hover:text-text focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30",
            lg ? "right-3 size-10" : "right-2 size-8",
          )}
        >
          <X className={lg ? "size-5" : "size-4"} strokeWidth={2.75} aria-hidden />
        </button>
      )}
    </div>
  );
}
