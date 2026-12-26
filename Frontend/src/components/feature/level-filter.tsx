import { cn } from "@/lib/utils";
import { LEVELS } from "@/lib/lesson";
import type { LessonLevel } from "@/types/content";

export interface LevelFilterProps {
  value: LessonLevel | "all";
  onChange: (level: LessonLevel | "all") => void;
  className?: string;
}

const OPTIONS: (LessonLevel | "all")[] = ["all", "easy", "medium", "hard"];

/** Level chips wear their level's clay colour when chosen, matching the
 * caps on the lesson cards they filter. */
export function LevelFilter({ value, onChange, className }: LevelFilterProps) {
  return (
    <div
      role="group"
      aria-label="Cấp độ"
      className={cn("flex flex-wrap items-center gap-2.5", className)}
    >
      {OPTIONS.map((key) => {
        const isActive = value === key;
        const level = key === "all" ? null : LEVELS[key];
        return (
          <button
            key={key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(key)}
            className={cn(
              "clay-press inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-5 font-display text-[16px] font-bold",
              "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30",
              isActive
                ? cn(
                    "clay-fill",
                    level ? cn(level.clay, "text-text") : "bg-primary text-primary-foreground",
                  )
                : "bg-surface text-text shadow-sm hover:text-primary",
            )}
          >
            {level && (
              <span
                aria-hidden
                className={cn("size-3 rounded-full", isActive ? "bg-text/80" : level.clay)}
              />
            )}
            {level ? level.label : "Mọi cấp độ"}
          </button>
        );
      })}
    </div>
  );
}
