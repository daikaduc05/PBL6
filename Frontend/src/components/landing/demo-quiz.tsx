"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, Lightbulb, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The "Bài tập nhanh" at the end of the real lesson "Hiện tại tiếp diễn
// (Present Continuous)" in the content service, turned into four choices.
const QUESTION = {
  lesson: "Hiện tại tiếp diễn (Present Continuous)",
  prompt: ["Look! The children", "in the garden."],
  options: ["play", "are playing", "played", "is playing"],
  answer: "are playing",
  hint: "“Look!” báo hiệu việc đang xảy ra ngay lúc nói, và “the children” là số nhiều.",
  explain: "Đúng rồi! S + are + V-ing: việc đang diễn ra ngay lúc nói.",
};

const LETTER_CLAYS = ["bg-clay-sky", "bg-clay-tangerine", "bg-clay-mint", "bg-clay-bubblegum"];

const CRUMBS = [
  { x: -170, y: -110, c: "bg-secondary rounded-full size-5" },
  { x: 160, y: -120, c: "bg-clay-bubblegum rounded-md size-6 rotate-12" },
  { x: -200, y: 20, c: "bg-clay-mint rounded-full size-4" },
  { x: 190, y: 10, c: "bg-clay-sky rounded-md size-5 -rotate-12" },
  { x: -100, y: -170, c: "bg-clay-tangerine rounded-md size-4" },
  { x: 90, y: -170, c: "bg-secondary rounded-md size-4 rotate-45" },
];

export function DemoQuiz() {
  const [picked, setPicked] = React.useState<string | null>(null);
  const [tries, setTries] = React.useState(0);
  const correct = picked === QUESTION.answer;

  function choose(opt: string) {
    if (correct) return;
    setPicked(opt);
    setTries((t) => t + 1);
  }

  return (
    <div className="relative rounded-xl bg-surface p-5 shadow-lg sm:p-8">
      <p className="text-body-sm font-extrabold text-text-muted">
        Câu hỏi trong bài “{QUESTION.lesson}”
      </p>
      <p
        id="demo-q"
        className="mt-3 font-display text-[28px] font-bold leading-tight text-text sm:text-[34px]"
      >
        {QUESTION.prompt[0]}{" "}
        <span
          className={cn(
            "inline-block min-w-28 rounded-md px-2 text-center transition-colors",
            correct
              ? "animate-pop bg-clay-mint/30 text-success"
              : "border-b-4 border-dashed border-primary/50 text-primary",
          )}
        >
          {correct ? QUESTION.answer : "___"}
        </span>{" "}
        {QUESTION.prompt[1]}
      </p>

      <div role="radiogroup" aria-labelledby="demo-q" className="mt-6 grid gap-3 sm:grid-cols-2">
        {QUESTION.options.map((opt, i) => {
          const isPicked = picked === opt;
          const isRight = isPicked && correct;
          const isWrong = isPicked && !correct;
          return (
            <button
              // a fresh key on each wrong pick replays the shake
              key={isWrong ? `${opt}-${tries}` : opt}
              type="button"
              role="radio"
              aria-checked={isPicked}
              disabled={correct && !isPicked}
              onClick={() => choose(opt)}
              className={cn(
                "clay-press flex min-h-16 items-center gap-3 rounded-lg border-[3px] p-3 text-left",
                "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 disabled:opacity-50",
                isRight
                  ? "border-success bg-success/10"
                  : isWrong
                    ? "animate-shake border-danger bg-danger/8"
                    : "border-transparent bg-surface-2/70 hover:bg-surface-2",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-md font-display text-xl font-extrabold text-text clay-fill",
                  LETTER_CLAYS[i],
                )}
              >
                {String.fromCharCode(65 + i)}
              </span>
              <span className="flex-1 font-display text-xl font-bold text-text">{opt}</span>
              {isRight && (
                <span className="animate-pop flex size-8 items-center justify-center rounded-full bg-success text-success-foreground">
                  <Check className="size-5" strokeWidth={3.5} aria-hidden />
                  <span className="sr-only">Đúng</span>
                </span>
              )}
              {isWrong && (
                <span className="animate-pop flex size-8 items-center justify-center rounded-full bg-danger text-danger-foreground">
                  <X className="size-5" strokeWidth={3.5} aria-hidden />
                  <span className="sr-only">Sai</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div aria-live="polite" className="mt-5 min-h-[72px]">
        {correct ? (
          <div className="relative flex flex-col gap-4 rounded-lg bg-clay-mint/20 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div aria-hidden className="pointer-events-none absolute left-1/2 top-0">
              {CRUMBS.map((c, i) => (
                <span
                  key={i}
                  className={cn("absolute clay-fill", c.c)}
                  style={{
                    animation: `crumb 800ms var(--ease-out-expo) ${i * 30}ms both`,
                    ["--x" as string]: `${c.x}px`,
                    ["--y" as string]: `${c.y}px`,
                  }}
                />
              ))}
            </div>
            <p className="text-body-lg font-bold text-success">{QUESTION.explain}</p>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPicked(null);
                  setTries(0);
                }}
              >
                <RotateCcw className="size-4" strokeWidth={2.5} aria-hidden />
                Chơi lại
              </Button>
              <Button asChild size="sm">
                <Link href="/register">
                  Làm cả bài
                  <ArrowRight className="size-4" strokeWidth={2.75} aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        ) : picked ? (
          <p className="flex items-start gap-3 rounded-lg bg-secondary/25 p-4 text-body font-bold text-text">
            <Lightbulb
              className="mt-0.5 size-5 shrink-0 text-warning"
              strokeWidth={2.5}
              aria-hidden
            />
            Chưa đúng, thử lại nhé! {QUESTION.hint}
          </p>
        ) : (
          <p className="pt-2 text-body text-text-muted">Chọn một đáp án, kết quả hiện ngay.</p>
        )}
      </div>
    </div>
  );
}
