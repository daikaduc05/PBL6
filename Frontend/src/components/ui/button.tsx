import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

// design-system.md §8: variants primary/secondary/outline/ghost/destructive/
// link (+ success, for "submit and finish" moments like handing in a quiz);
// sizes sm(40px)/md(48px)/lg(56px)/icon(44px square). Every variant but
// link is a clay piece: it squashes on press and springs back.; disabled = 50% opacity, no
// pointer events; loading = spinner replaces label, width unchanged.
const VARIANT_CLASSES: Record<string, string> = {
  primary: "bg-primary text-primary-foreground clay-fill hover:bg-primary-hover",
  secondary: "bg-secondary text-secondary-foreground clay-fill hover:brightness-105",
  outline:
    "border-2 border-border bg-surface text-text shadow-sm hover:border-primary/40 hover:text-primary",
  ghost: "text-text hover:bg-primary/10 hover:text-primary",
  destructive: "bg-danger text-danger-foreground clay-fill hover:brightness-110",
  success: "bg-success text-success-foreground clay-fill hover:brightness-110",
  link: "h-auto p-0 text-primary underline-offset-4 hover:underline",
};

// Clay sizes run one step larger than the old scale: 40 / 48 / 56px.
const SIZE_CLASSES: Record<string, string> = {
  sm: "h-10 px-4 text-[15px]",
  md: "h-12 px-5 text-[17px]",
  lg: "h-14 px-7 text-lg",
  icon: "size-11 p-0",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANT_CLASSES;
  size?: keyof typeof SIZE_CLASSES;
  loading?: boolean;
  /** Renders the single child element (e.g. next/link's <Link>) with the
   * button's classes instead of a <button> — a minimal stand-in for Radix's
   * Slot, just enough for "a link that looks like a button." */
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      asChild = false,
      children,
      ...props
    },
    ref,
  ) => {
    const classes = cn(
      "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-display font-bold leading-none",
      variant !== "link" && "clay-press",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      "disabled:pointer-events-none disabled:opacity-50",
      VARIANT_CLASSES[variant],
      variant !== "link" && SIZE_CLASSES[size],
      className,
    );

    if (asChild && React.isValidElement(children)) {
      return React.cloneElement(children as React.ReactElement<{ className?: string }>, {
        className: cn(
          classes,
          (children as React.ReactElement<{ className?: string }>).props.className,
        ),
      });
    }

    return (
      <button ref={ref} disabled={disabled || loading} className={classes} {...props}>
        {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
