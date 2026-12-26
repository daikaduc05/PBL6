"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

// design-system.md §8 Modal: overlay black/50, panel surface + radius-lg +
// shadow-lg, closes on Esc and overlay click. Replaces the hand-rolled
// `fixed inset-0` overlays each page used to carry, which had no Esc, no
// focus handling and no dialog semantics.

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Leading icon tile next to the title, e.g. a warning glyph. */
  icon?: React.ReactNode;
  children?: React.ReactNode;
  /** Buttons row, right-aligned. */
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  /** Block Esc / overlay close while a request is in flight. */
  dismissible?: boolean;
  className?: string;
}

const SIZE: Record<NonNullable<DialogProps["size"]>, string> = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export function Dialog({
  open,
  onClose,
  title,
  description,
  icon,
  children,
  footer,
  size = "sm",
  dismissible = true,
  className,
}: DialogProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const titleId = React.useId();
  const descId = React.useId();
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  const dismissibleRef = React.useRef(dismissible);
  dismissibleRef.current = dismissible;

  React.useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first =
      panel?.querySelector<HTMLElement>("[data-autofocus]") ??
      panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && dismissibleRef.current) {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const firstEl = items[0]!;
      const lastEl = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        aria-hidden
        className="animate-fade-in absolute inset-0 bg-text/50 backdrop-blur-[2px]"
        onClick={() => dismissible && onClose()}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          "animate-plop relative flex max-h-[90svh] w-full flex-col rounded-t-xl bg-surface shadow-lg outline-none sm:rounded-xl",
          SIZE[size],
          className,
        )}
      >
        <div className="flex items-start gap-4 p-6 pb-4">
          {icon && <div className="shrink-0">{icon}</div>}
          <div className="min-w-0 flex-1 space-y-1">
            <h2 id={titleId} className="text-h2 text-text">
              {title}
            </h2>
            {description && (
              <div id={descId} className="text-body text-text-muted">
                {description}
              </div>
            )}
          </div>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="clay-press -mr-2 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-5" strokeWidth={2.5} aria-hidden />
            </button>
          )}
        </div>
        {children && <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">{children}</div>}
        {footer && (
          <div className="flex flex-col-reverse gap-3 px-6 pb-6 pt-2 sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/** Round tinted tile for a dialog's leading icon. */
export function DialogIcon({
  tone = "primary",
  children,
}: {
  tone?: "primary" | "danger" | "warning" | "success";
  children: React.ReactNode;
}) {
  const tones = {
    primary: "bg-primary/12 text-primary",
    danger: "bg-danger/12 text-danger",
    warning: "bg-secondary/30 text-warning",
    success: "bg-clay-mint/20 text-success",
  };
  return (
    <div
      className={cn(
        "animate-pop flex size-14 items-center justify-center rounded-lg [&_svg]:size-7",
        tones[tone],
      )}
    >
      {children}
    </div>
  );
}
