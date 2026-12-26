"use client";

import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from "lucide-react";
import { useToastStore, type ToastVariant } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const VARIANT_STYLES: Record<ToastVariant, { icon: typeof Info; classes: string }> = {
  success: { icon: CheckCircle2, classes: "border-success/30 text-success" },
  danger: { icon: AlertCircle, classes: "border-danger/30 text-danger" },
  warning: { icon: AlertTriangle, classes: "border-warning/30 text-warning" },
  info: { icon: Info, classes: "border-info/30 text-info" },
};

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-20 z-[var(--z-toast)] flex flex-col gap-2 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-full sm:max-w-sm lg:bottom-6 lg:right-6"
    >
      {toasts.map((t) => {
        const { icon: Icon, classes } = VARIANT_STYLES[t.variant];
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              "animate-toast-in pointer-events-auto flex items-center gap-3 rounded-lg border-2 bg-surface px-4 py-3.5 text-body shadow-lg",
              classes,
            )}
          >
            <Icon className="animate-pop size-6 shrink-0" strokeWidth={2.5} aria-hidden />
            <p className="flex-1 font-bold text-text">{t.title}</p>
            <button
              onClick={() => dismiss(t.id)}
              aria-label="Đóng thông báo"
              className="-m-1 rounded-sm p-1 text-text-muted transition-colors hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
