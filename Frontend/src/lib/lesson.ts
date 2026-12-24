import type { LessonLevel } from "@/types/content";

/** Level vocabulary shared by every lesson surface. Each level has its own
 * clay colour (mint → tangerine → bubblegum) so a lesson's difficulty reads
 * at a glance, always paired with its text label — colour is never the only
 * signal (design-system.md §9). */
export const LEVELS: Record<
  LessonLevel,
  {
    label: string;
    badge: "mint" | "tangerine" | "bubblegum";
    /** Solid clay fill for caps, dots and bars. */
    clay: string;
    /** 1–3 filled pips for the level meter. */
    pips: number;
  }
> = {
  easy: { label: "Cơ bản", badge: "mint", clay: "bg-clay-mint", pips: 1 },
  medium: { label: "Trung bình", badge: "tangerine", clay: "bg-clay-tangerine", pips: 2 },
  hard: { label: "Nâng cao", badge: "bubblegum", clay: "bg-clay-bubblegum", pips: 3 },
};

export function levelInfo(level: string) {
  return (
    LEVELS[level as LessonLevel] ?? {
      label: level,
      badge: "neutral" as const,
      clay: "bg-surface-2",
      pips: 0,
    }
  );
}
