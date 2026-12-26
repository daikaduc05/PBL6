import * as React from "react";
import { cn } from "@/lib/utils";

/** One h1 per page (design-system.md §3) with its supporting line and the
 * page's primary actions, aligned the same way on every screen. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "animate-rise-in flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-2">
        <h1 className="text-h1 text-text">{title}</h1>
        {description && <p className="max-w-2xl text-body-lg text-text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}
