"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LevelPips } from "@/components/feature/lesson-card";
import { useRecommendations } from "@/hooks/use-coach";
import { levelInfo } from "@/lib/lesson";
import { cn } from "@/lib/utils";
import type { Recommendation } from "@/types/coach";

const LABELS: Record<Recommendation["reason"], string> = {
  roadmap: "Lộ trình",
  review: "Ôn lại",
  retry: "Làm lại",
  continue: "Học tiếp",
  level_up: "Nâng mức",
  favorite: "Đã lưu",
  start: "Bắt đầu",
};

/** "What next?" for this learner. An extra on pages that work without it,
 * so while loading, on error or with nothing to suggest it shows nothing. */
export function RecommendedLessons({ max = 3 }: { max?: number }) {
  const { data = [] } = useRecommendations();
  if (data.length === 0) return null;

  return (
    <section aria-labelledby="recommended-title" className="space-y-4">
      <h2 id="recommended-title" className="text-h2 text-text">
        Nên học tiếp
      </h2>
      <ul className="grid gap-4 md:grid-cols-3">
        {data.slice(0, max).map((r) => (
          <li
            key={r.lesson_id}
            className="clay-press group relative flex flex-col gap-3 rounded-lg bg-surface p-5 shadow-sm hover:shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-text">
              <span
                className={cn(
                  "rounded-full px-3 py-1.5 font-display text-[15px] font-bold leading-none",
                  levelInfo(r.level).clay,
                )}
              >
                {LABELS[r.reason]}
              </span>
              <LevelPips level={r.level} />
            </div>
            <h3 className="text-h3 text-text group-hover:text-primary">
              <Link
                href={`/lessons/${r.lesson_id}`}
                className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-4 focus-visible:after:ring-primary/40"
              >
                {r.title}
              </Link>
            </h3>
            <p className="flex-1 text-body-sm text-text-muted">{r.message}</p>
            <ArrowRight
              className="size-5 text-primary transition-transform group-hover:translate-x-1"
              aria-hidden
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
