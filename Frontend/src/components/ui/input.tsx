import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

// design-system.md §8: height 40px (md), border `border`, focus -> 2px ring
// offset 2px, error state = danger border (helper text rendered by the
// caller, below — never only a red border with no text).
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          "h-12 w-full rounded-md border-2 bg-surface px-4 text-body text-text shadow-[inset_0_2px_0_rgb(30_27_58/0.04)] transition-[border-color,box-shadow] duration-150 placeholder:text-text-muted hover:border-primary/40 focus-visible:border-primary",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20",
          "disabled:cursor-not-allowed disabled:opacity-50",
          error ? "border-danger hover:border-danger" : "border-border",
          className,
        )}
        aria-invalid={error || undefined}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";
