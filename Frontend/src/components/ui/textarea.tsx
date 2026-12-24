import * as React from "react";
import { cn } from "@/lib/utils";

// Same contract as Input (design-system.md §8): border `border`, focus ring
// 2px offset 2px, error = danger border plus helper text from the caller.
export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-md border-2 bg-surface px-4 py-3 text-body text-text shadow-[inset_0_2px_0_rgb(30_27_58/0.04)] transition-[border-color,box-shadow] duration-150 placeholder:text-text-muted hover:border-primary/40 focus-visible:border-primary",
        "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20",
        "disabled:cursor-not-allowed disabled:opacity-50",
        error ? "border-danger hover:border-danger" : "border-border",
        className,
      )}
      aria-invalid={error || undefined}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
