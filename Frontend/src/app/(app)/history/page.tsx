"use client";

import * as React from "react";
import Link from "next/link";
import {
  History,
  Calendar,
  BookOpen,
  RotateCcw,
  Check,
  TrendingUp,
  Trophy,
  BookCheck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SearchField } from "@/components/ui/search-field";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/state";
import { RecommendedLessons } from "@/components/coach/recommended-lessons";
import { LevelPips } from "@/components/feature/lesson-card";
import { useHistory } from "@/hooks/use-history";
import { cn, formatDate } from "@/lib/utils";

/** Passing bar used across this page (scores are out of 100). */
const PASS_SCORE = 80;

function StatTile({
  icon: Icon,
  label,
  value,
  suffix,
  tone,
  index,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  suffix?: string;
  tone: string;
  index: number;
}) {
  return (
    <div
      style={{ "--i": index } as React.CSSProperties}
      className={cn("animate-plop relative overflow-hidden rounded-xl p-5 clay-fill sm:p-6", tone)}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full bg-white/20"
      />
      <Icon className="relative size-8" strokeWidth={2.5} aria-hidden />
      <p className="relative mt-4 font-display text-5xl font-extrabold leading-none tracking-[-0.02em]">
        <span className="tabular">{value}</span>
        {suffix && <span className="text-2xl opacity-70">{suffix}</span>}
      </p>
      <p className="relative mt-2 text-body font-bold opacity-90">{label}</p>
    </div>
  );
}

export default function HistoryPage() {
  const { data: attempts = [], isLoading, isError, refetch } = useHistory();
  const [searchTerm, setSearchTerm] = React.useState("");

  const filtered = React.useMemo(() => {
    if (!searchTerm.trim()) return attempts;
    const term = searchTerm.toLowerCase();
    return attempts.filter(
      (a) =>
        (a.lesson_title || "").toLowerCase().includes(term) ||
        (a.level || "").toLowerCase().includes(term),
    );
  }, [attempts, searchTerm]);

  // Calculate statistics
  const totalCompleted = attempts.length;
  const avgScore = totalCompleted
    ? Math.round(attempts.reduce((sum, a) => sum + a.highest_score, 0) / totalCompleted)
    : 0;
  const passedCount = attempts.filter((a) => a.highest_score >= PASS_SCORE).length;

  return (
    <div className="space-y-10">
      <PageHeader
        title="Tiến độ học tập"
        description="Xem lại điểm các bài quiz đã làm và ôn lại phần chưa vững."
      />

      <section aria-label="Tổng quan" className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
        <StatTile
          index={0}
          icon={BookCheck}
          label="Bài đã hoàn thành"
          value={totalCompleted}
          tone="bg-primary text-primary-foreground"
        />
        <StatTile
          index={1}
          icon={TrendingUp}
          label="Điểm trung bình"
          value={avgScore}
          suffix="/100"
          tone="bg-clay-mint text-text"
        />
        <StatTile
          index={2}
          icon={Trophy}
          label={`Bài đạt từ ${PASS_SCORE} điểm`}
          value={passedCount}
          tone="bg-secondary text-secondary-foreground"
        />
      </section>

      <RecommendedLessons />

      <section aria-labelledby="history-list-title" className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="history-list-title" className="text-h2 text-text">
            Bài đã làm
          </h2>
          <SearchField
            value={searchTerm}
            onChange={setSearchTerm}
            label="Tìm trong lịch sử"
            placeholder="Tìm bài trong lịch sử..."
            className="w-full sm:w-80"
          />
        </div>

        {isLoading ? (
          <div className="space-y-4" role="status" aria-label="Đang tải">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title="Không tải được lịch sử làm bài"
            action={
              <Button variant="outline" onClick={() => refetch()}>
                <RotateCcw className="size-4" strokeWidth={2.5} aria-hidden />
                Thử lại
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={History}
            title={searchTerm ? "Không có bài nào khớp" : "Bạn chưa làm quiz nào"}
            description={
              searchTerm
                ? "Thử tìm với từ khoá khác."
                : "Học một bài và làm quiz cuối bài, điểm của bạn sẽ hiện ở đây."
            }
            action={
              !searchTerm && (
                <Button asChild size="lg">
                  <Link href="/categories">
                    <BookOpen className="size-5" strokeWidth={2.5} aria-hidden />
                    Khám phá bài học
                  </Link>
                </Button>
              )
            }
          />
        ) : (
          <ul className="space-y-4">
            {filtered.map((item, idx) => {
              const isPassed = item.highest_score >= PASS_SCORE;
              const band = isPassed
                ? "bg-clay-mint text-text"
                : item.highest_score >= 50
                  ? "bg-secondary text-secondary-foreground"
                  : "bg-clay-bubblegum text-text";

              return (
                <li
                  key={item.id}
                  style={{ "--i": Math.min(idx, 10) } as React.CSSProperties}
                  className="animate-plop flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-sm sm:flex-row sm:items-center sm:gap-5 sm:p-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    {/* Score medal */}
                    <div
                      className={cn(
                        "relative flex size-20 shrink-0 flex-col items-center justify-center rounded-full clay-fill",
                        band,
                      )}
                      aria-label={`Điểm cao nhất ${item.highest_score} trên 100${isPassed ? ", đạt" : ""}`}
                    >
                      <span
                        className="tabular font-display text-3xl font-extrabold leading-none"
                        aria-hidden
                      >
                        {item.highest_score}
                      </span>
                      <span className="text-[11px] font-extrabold opacity-75" aria-hidden>
                        điểm
                      </span>
                      {isPassed && (
                        <span
                          aria-hidden
                          className="absolute -right-1 -top-1 flex size-7 items-center justify-center rounded-full bg-success text-success-foreground ring-4 ring-surface"
                        >
                          <Check className="size-4" strokeWidth={3.5} />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1.5">
                      <h3 className="line-clamp-2 text-h3 text-text">
                        {item.lesson_title || `Bài học #${item.lesson_id.slice(0, 8)}`}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-text-muted">
                        {item.level && <LevelPips level={item.level} />}
                        <span className="inline-flex items-center gap-1.5 text-body-sm font-bold">
                          <Calendar className="size-4" strokeWidth={2.5} aria-hidden />
                          {formatDate(item.completed_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-3">
                    <Button asChild variant="outline" className="flex-1 sm:flex-none">
                      <Link href={`/lessons/${item.lesson_id}`}>
                        <BookOpen className="size-5" strokeWidth={2.5} aria-hidden />
                        Xem bài
                      </Link>
                    </Button>
                    <Button asChild className="flex-1 sm:flex-none">
                      <Link href={`/quiz/${item.lesson_id}`}>
                        <RotateCcw className="size-5" strokeWidth={2.5} aria-hidden />
                        Làm lại
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
