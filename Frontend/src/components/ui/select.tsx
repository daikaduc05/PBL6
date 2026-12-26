import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// A styled native <select>: keeps the platform picker (best on touch and
// for screen readers) but matches Input's height, border and focus ring.
export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
  wrapperClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, wrapperClassName, error, children, ...props }, ref) => (
    <div className={cn("relative", wrapperClassName)}>
      <select
        ref={ref}
        className={cn(
          "h-12 w-full cursor-pointer appearance-none rounded-md border-2 bg-surface pl-4 pr-10 text-body text-text shadow-[inset_0_2px_0_rgb(30_27_58/0.04)] transition-[border-color,box-shadow] duration-150 hover:border-primary/40 focus-visible:border-primary",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20",
          "disabled:cursor-not-allowed disabled:opacity-50",
          error ? "border-danger" : "border-border",
          className,
        )}
        aria-invalid={error || undefined}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-text-muted"
        aria-hidden
      />
    </div>
  ),
);
Select.displayName = "Select";
