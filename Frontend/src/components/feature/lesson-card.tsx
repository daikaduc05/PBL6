import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import { VipBadge } from "@/components/ui/badge";
import { FavoriteButton } from "@/components/feature/favorite-button";
import { markdownExcerpt } from "@/components/feature/lesson-body";
import { levelInfo } from "@/lib/lesson";
import { cn } from "@/lib/utils";
import type { Lesson } from "@/types/content";

/** Level meter: three clay pips, filled up to the lesson's level, next to
 * its text label so difficulty never rides on colour alone. */
export function LevelPips({ level, className }: { level: string; className?: string }) {
  const info = levelInfo(level);
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="flex gap-1" aria-hidden>
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={cn(
              "size-2.5 rounded-full",
              n <= info.pips ? "bg-current" : "bg-current opacity-25",
            )}
          />
        ))}
      </span>
      <span className="font-display text-[15px] font-bold leading-none">{info.label}</span>
    </span>
  );
}

export function LessonCard({
  lesson,
  index = 0,
  locked = false,
}: {
  lesson: Lesson;
  /** Position in the grid, used to stagger the drop-in animation. */
  index?: number;
  /** VIP lesson and the viewer is not VIP. */
  locked?: boolean;
}) {
  const info = levelInfo(lesson.level);
  const isVip = lesson.access === "vip";

  return (
    <article
      style={{ "--i": Math.min(index, 12) } as React.CSSProperties}
      className="animate-plop clay-press group relative flex flex-col overflow-hidden rounded-lg bg-surface shadow-sm hover:shadow-md"
    >
      {/* Coloured clay cap: the level's colour, level meter, VIP + save. */}
      <div className={cn("relative flex h-16 items-center justify-between px-5", info.clay)}>
        <LevelPips level={lesson.level} className="text-text" />
        <div className="relative z-10 flex items-center gap-2">
          {isVip && <VipBadge />}
          <FavoriteButton lessonId={lesson.id} onClay />
        </div>
        {/* rim light along the cap's top edge */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-white/35 to-transparent"
        />
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5 pt-4">
        <h3 className="line-clamp-2 text-h3 text-text transition-colors group-hover:text-primary">
          <Link
            href={`/lessons/${lesson.id}`}
            className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-4 focus-visible:after:ring-primary/40"
          >
            {lesson.title}
          </Link>
        </h3>
        <p className="line-clamp-3 text-body-sm text-text-muted">
          {lesson.body
            ? markdownExcerpt(lesson.body, 160)
            : "Bài học bao gồm kiến thức trọng tâm, ví dụ thực tế và bài tập trắc nghiệm."}
        </p>

        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="inline-flex items-center gap-2 font-display text-[17px] font-bold text-primary">
            {locked ? (
              <>
                <Lock className="size-4" strokeWidth={2.5} aria-hidden />
                Cần gói VIP
              </>
            ) : (
              "Học ngay"
            )}
          </span>
          <span
            aria-hidden
            className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground clay-fill transition-transform duration-300 ease-[var(--ease-spring)] group-hover:translate-x-1 group-hover:rotate-[-8deg]"
          >
            <ArrowRight className="size-5" strokeWidth={2.75} />
          </span>
        </div>
      </div>
    </article>
  );
}
