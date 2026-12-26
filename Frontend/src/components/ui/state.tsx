import * as React from "react";
import { AlertTriangle, type LucideIcon } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

// The four non-content states every data view needs (polish triage #2):
// loading, empty, error — plus a skeleton block. One look for all of them
// instead of a slightly different box on every page.

/** design-system.md §8: surface-2 + pulse; size it like the real content. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-lg bg-surface-2", className)} />;
}

export function LoadingState({
  label = "Đang tải...",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center",
        className,
      )}
    >
      <Spinner className="size-10" />
      <p className="font-display text-lg font-bold text-text-muted">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-5 rounded-xl border-2 border-dashed border-primary/25 bg-surface/60 px-6 py-14 text-center",
        className,
      )}
    >
      <div className="animate-float flex size-20 -rotate-6 items-center justify-center rounded-lg bg-primary text-primary-foreground clay-fill [--r:-6deg]">
        <Icon className="size-10" strokeWidth={2.25} aria-hidden />
      </div>
      <div className="max-w-md space-y-2">
        <h3 className="text-h2 text-text">{title}</h3>
        {description && <p className="text-body text-text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({
  title = "Không tải được dữ liệu",
  description = "Kiểm tra kết nối mạng rồi thử lại.",
  action,
  className,
}: {
  title?: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center gap-5 rounded-xl bg-surface px-6 py-12 text-center shadow-sm",
        className,
      )}
    >
      <div className="animate-wiggle flex size-20 items-center justify-center rounded-lg bg-danger text-danger-foreground clay-fill">
        <AlertTriangle className="size-10" strokeWidth={2.25} aria-hidden />
      </div>
      <div className="max-w-md space-y-2">
        <h3 className="text-h2 text-text">{title}</h3>
        {description && <p className="text-body text-text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
