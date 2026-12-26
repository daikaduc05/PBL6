import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({
  className,
  compact = false,
  onShell = false,
  wordmarkFromSm = false,
}: {
  className?: string;
  compact?: boolean;
  /** Sitting on the violet header bar: white clay tile, white wordmark. */
  onShell?: boolean;
  /** Narrow phones: keep only the tile visible (the name stays for screen readers). */
  wordmarkFromSm?: boolean;
}) {
  return (
    <div className={cn("group inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "flex -rotate-6 items-center justify-center rounded-md transition-transform duration-300 ease-[var(--ease-spring)] group-hover:rotate-6",
          onShell
            ? "bg-surface text-primary shadow-sm"
            : "bg-primary text-primary-foreground clay-fill",
          compact ? "size-10" : "size-12",
        )}
      >
        <GraduationCap className={compact ? "size-6" : "size-7"} strokeWidth={2.25} aria-hidden />
      </span>
      <span
        className={cn(
          "whitespace-nowrap font-display font-extrabold leading-none tracking-[-0.01em]",
          onShell ? "text-primary-foreground" : "text-text",
          compact ? "text-xl" : "text-[26px]",
          wordmarkFromSm && "max-sm:sr-only",
        )}
      >
        English Self-Study
      </span>
    </div>
  );
}
