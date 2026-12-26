"use client";

import * as React from "react";
import Link from "next/link";
import { Check, X, RotateCcw, BookOpen, Trophy, Sprout, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { splitQuestion } from "@/lib/quiz-question";
import { cn } from "@/lib/utils";
import type { QuizStudentResponse, QuizSubmitResponse } from "@/types/quiz";

export interface QuizResultProps {
  quiz: QuizStudentResponse;
  result: QuizSubmitResponse;
  onRetry: () => void;
}

/** Counts up to `to` once, on an ease-out curve. Reduced motion: no count. */
function useCountUp(to: number, ms = 900) {
  const [value, setValue] = React.useState(0);
  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setValue(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return value;
}

// Clay crumbs that burst out of the score when the quiz is passed.
const CRUMBS = [
  { x: -150, y: -90, c: "bg-secondary", s: "size-5 rounded-full" },
  { x: 140, y: -110, c: "bg-clay-bubblegum", s: "size-6 rounded-md rotate-12" },
  { x: -180, y: 30, c: "bg-clay-mint", s: "size-4 rounded-full" },
  { x: 175, y: 20, c: "bg-clay-sky", s: "size-5 rounded-md -rotate-12" },
  { x: -90, y: -140, c: "bg-clay-tangerine", s: "size-4 rounded-md" },
  { x: 80, y: -150, c: "bg-secondary", s: "size-4 rounded-md rotate-45" },
  { x: -120, y: 110, c: "bg-clay-sky", s: "size-3 rounded-full" },
  { x: 120, y: 105, c: "bg-clay-mint", s: "size-5 rounded-md rotate-6" },
];

export function QuizResult({ quiz, result, onRetry }: QuizResultProps) {
  const isPassed = result.passed;
  const shownScore = useCountUp(result.score);

  const resultMap = new Map(result.results.map((r) => [r.question_id, r]));

  return (
    <div className="space-y-10">
      {/* Score piece */}
      <section
        aria-labelledby="score-title"
        className={cn(
          "animate-plop relative overflow-hidden rounded-xl p-6 text-center clay-fill sm:p-10",
          isPassed ? "bg-clay-mint text-text" : "bg-secondary text-secondary-foreground",
        )}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -left-10 -top-10 size-40 rounded-full bg-white/25"
        />

        <div className="relative mx-auto flex w-fit flex-col items-center">
          {isPassed && (
            <div aria-hidden className="pointer-events-none absolute left-1/2 top-12">
              {CRUMBS.map((c, i) => (
                <span
                  key={i}
                  className={cn("absolute clay-fill", c.c, c.s)}
                  style={{
                    animation: `crumb 900ms var(--ease-out-expo) ${150 + i * 30}ms both`,
                    ["--x" as string]: `${c.x}px`,
                    ["--y" as string]: `${c.y}px`,
                  }}
                />
              ))}
            </div>
          )}
          <div className="animate-pop flex size-24 rotate-[-6deg] items-center justify-center rounded-xl bg-surface shadow-md [animation-delay:120ms]">
            {isPassed ? (
              <Trophy className="size-14 fill-secondary text-warning" strokeWidth={2} aria-hidden />
            ) : (
              <Sprout className="size-14 text-success" strokeWidth={2.25} aria-hidden />
            )}
          </div>
        </div>

        <div className="relative mt-6 space-y-2">
          <h2 id="score-title" className="text-h2">
            {isPassed ? "Xuất sắc, bạn đã đạt!" : "Chưa đạt, thử lại nhé!"}
          </h2>
          <p className="font-display text-[88px] font-extrabold leading-none tracking-[-0.03em]">
            <span className="tabular">{shownScore}</span>
            <span className="text-[40px] opacity-60">/100</span>
          </p>
          <p className="text-body-lg">
            Đúng{" "}
            <span className="tabular font-extrabold">
              {result.correct_answers_count}/{result.total_questions}
            </span>{" "}
            câu hỏi
          </p>
        </div>

        <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" onClick={onRetry}>
            <RotateCcw className="size-5" strokeWidth={2.75} aria-hidden />
            Làm lại
          </Button>
          <Button asChild size="lg" variant="outline" className="border-transparent">
            <Link href={`/lessons/${result.lesson_id}`}>
              <BookOpen className="size-5" strokeWidth={2.5} aria-hidden />
              Xem lại bài học
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="ghost"
            className="hover:bg-white/30 hover:text-inherit"
          >
            <Link href="/categories">
              Bài khác
              <ArrowRight className="size-5" strokeWidth={2.75} aria-hidden />
            </Link>
          </Button>
        </div>
      </section>

      {/* Review */}
      <section aria-labelledby="review-title" className="space-y-5">
        <h2 id="review-title" className="text-h2 text-text">
          Xem lại từng câu
        </h2>

        <ol className="space-y-5">
          {quiz.questions.map((q, idx) => {
            const qResult = resultMap.get(q.id);
            const isCorrect = qResult?.is_correct ?? false;
            const selectedSet = new Set(qResult?.selected_option_ids || []);
            const correctSet = new Set(qResult?.correct_option_ids || []);

            return (
              <li
                key={q.id}
                style={{ "--i": idx } as React.CSSProperties}
                className="animate-plop rounded-xl bg-surface p-5 shadow-sm sm:p-6"
              >
                <div className="flex items-start gap-4">
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-md clay-fill",
                      isCorrect
                        ? "bg-success text-success-foreground"
                        : "bg-danger text-danger-foreground",
                    )}
                  >
                    {isCorrect ? (
                      <Check className="size-6" strokeWidth={3.5} aria-hidden />
                    ) : (
                      <X className="size-6" strokeWidth={3.5} aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <p className="text-body-sm font-extrabold text-text-muted">
                      Câu {idx + 1} · {isCorrect ? "Đúng" : "Sai"}
                    </p>
                    <p className="font-display text-xl font-bold leading-snug text-text">
                      {splitQuestion(q.content).prompt}
                    </p>
                  </div>
                </div>

                <ul className="mt-5 grid gap-2.5">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = selectedSet.has(opt.id);
                    const isCorrectAnswer = correctSet.has(opt.id);
                    const isWrongPick = isSelected && !isCorrectAnswer;
                    const letter = String.fromCharCode(65 + optIdx);

                    return (
                      <li
                        key={opt.id}
                        className={cn(
                          "flex min-h-14 items-center gap-3 rounded-lg border-[3px] px-3 py-2",
                          isCorrectAnswer
                            ? "border-success bg-success/10"
                            : isWrongPick
                              ? "border-danger bg-danger/8"
                              : "border-transparent bg-surface-2/60",
                        )}
                      >
                        <span
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-md font-display text-lg font-extrabold",
                            isCorrectAnswer
                              ? "bg-success text-success-foreground"
                              : isWrongPick
                                ? "bg-danger text-danger-foreground"
                                : "bg-surface text-text-muted",
                          )}
                          aria-hidden
                        >
                          {letter}
                        </span>
                        <span className="flex-1 text-body font-bold text-text">{opt.content}</span>
                        {isCorrectAnswer && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-success px-3 py-1 text-caption text-success-foreground">
                            <Check className="size-4" strokeWidth={3} aria-hidden />
                            Đáp án đúng
                          </span>
                        )}
                        {isWrongPick && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-danger px-3 py-1 text-caption text-danger-foreground">
                            <X className="size-4" strokeWidth={3} aria-hidden />
                            Bạn chọn
                          </span>
                        )}
                        {isSelected && isCorrectAnswer && (
                          <span className="sr-only">(bạn đã chọn)</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
