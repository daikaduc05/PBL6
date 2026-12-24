"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Check, Clock, Send, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogIcon } from "@/components/ui/dialog";
import { splitQuestion } from "@/lib/quiz-question";
import { cn } from "@/lib/utils";
import type { QuizStudentResponse, AnswerSubmit } from "@/types/quiz";

export interface QuizRunnerProps {
  quiz: QuizStudentResponse;
  onSubmit: (answers: AnswerSubmit[], durationSeconds: number) => void;
  isSubmitting?: boolean;
}

// One answer colour per letter, so A/B/C/D read like four different clay
// pieces on the table. Selection is shown with a violet ring plus a check
// mark in a fixed cell — never colour alone.
const LETTER_CLAYS = ["bg-clay-sky", "bg-clay-tangerine", "bg-clay-mint", "bg-clay-bubblegum"];

function formatDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function QuizRunner({ quiz, onSubmit, isSubmitting = false }: QuizRunnerProps) {
  const [currentIdx, setCurrentIdx] = React.useState(0);
  const [direction, setDirection] = React.useState<"next" | "prev">("next");
  const [answers, setAnswers] = React.useState<Record<string, string[]>>({});
  const [secondsElapsed, setSecondsElapsed] = React.useState(0);
  const [showConfirm, setShowConfirm] = React.useState(false);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setSecondsElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const questions = quiz.questions;
  const currentQ = questions[currentIdx];
  const totalQ = questions.length;

  if (!currentQ) {
    return (
      <div className="rounded-xl bg-surface p-8 text-center text-body text-text-muted shadow-sm">
        Không có câu hỏi nào trong bài quiz này.
      </div>
    );
  }

  const { passage, prompt } = splitQuestion(currentQ.content);
  const selectedOptions = answers[currentQ.id] || [];
  const isMulti = currentQ.type !== "SINGLE_CHOICE";

  function goTo(idx: number) {
    setDirection(idx >= currentIdx ? "next" : "prev");
    setCurrentIdx(idx);
  }

  function handleSelectOption(optionId: string) {
    if (!currentQ) return;
    if (!isMulti) {
      setAnswers((prev) => ({ ...prev, [currentQ.id]: [optionId] }));
    } else {
      setAnswers((prev) => {
        const currentSelected = prev[currentQ.id] || [];
        const updated = currentSelected.includes(optionId)
          ? currentSelected.filter((id) => id !== optionId)
          : [...currentSelected, optionId];
        return { ...prev, [currentQ.id]: updated };
      });
    }
  }

  const answeredCount = Object.keys(answers).filter(
    (qId) => (answers[qId]?.length || 0) > 0,
  ).length;

  function handleTriggerSubmit() {
    if (answeredCount < totalQ) {
      setShowConfirm(true);
    } else {
      performSubmit();
    }
  }

  function performSubmit() {
    setShowConfirm(false);
    const formattedAnswers: AnswerSubmit[] = questions.map((q) => ({
      question_id: q.id,
      selected_option_ids: answers[q.id] || [],
    }));
    onSubmit(formattedAnswers, secondsElapsed);
  }

  const isLast = currentIdx === totalQ - 1;
  const progress = (answeredCount / totalQ) * 100;

  return (
    <div className="space-y-6">
      {/* Title, progress and timer */}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-h2 text-text">{quiz.title}</h1>
            <p className="text-body text-text-muted">
              Đã trả lời{" "}
              <span className="tabular font-extrabold text-primary">
                {answeredCount}/{totalQ}
              </span>{" "}
              câu
            </p>
          </div>
          <div
            className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-surface px-4 font-display text-lg font-bold text-text shadow-sm"
            aria-label={`Thời gian làm bài ${formatDuration(secondsElapsed)}`}
          >
            <Clock className="size-5 text-primary" strokeWidth={2.5} aria-hidden />
            <span className="tabular" aria-hidden>
              {formatDuration(secondsElapsed)}
            </span>
          </div>
        </div>

        <div
          className="h-5 w-full overflow-hidden rounded-full bg-surface p-1 shadow-sm"
          role="progressbar"
          aria-label="Tiến độ trả lời"
          aria-valuemin={0}
          aria-valuemax={totalQ}
          aria-valuenow={answeredCount}
        >
          <div
            className="relative h-full rounded-full bg-clay-mint transition-[width] duration-500 ease-[var(--ease-spring)]"
            style={{ width: `${Math.max(progress, answeredCount > 0 ? 6 : 0)}%` }}
          >
            <span className="absolute inset-x-2 top-0.5 h-1 rounded-full bg-white/50" />
          </div>
        </div>
      </div>

      {/* The question owns the stage; the next one slides in. */}
      <section
        key={currentQ.id}
        aria-labelledby={`q-${currentQ.id}`}
        className={cn(
          "rounded-xl bg-surface p-5 shadow-md sm:p-8",
          direction === "next" ? "animate-slide-next" : "animate-slide-prev",
        )}
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <span className="flex h-10 items-center rounded-full bg-primary px-4 font-display text-[17px] font-extrabold text-primary-foreground clay-fill">
            Câu {currentIdx + 1}
            <span className="font-bold opacity-75">/{totalQ}</span>
          </span>
          <span className="rounded-full bg-surface-2 px-4 py-2 text-body-sm font-bold text-text-muted">
            {isMulti ? "Chọn nhiều đáp án" : "Chọn 1 đáp án"}
          </span>
        </div>

        {passage && (
          <div
            role="region"
            aria-label="Đoạn đọc"
            tabIndex={0}
            className="mb-6 max-h-[50vh] space-y-3 overflow-y-auto rounded-lg bg-surface-2/60 p-5 text-body text-text focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
          >
            {passage.split("\n").map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        )}

        <p
          id={`q-${currentQ.id}`}
          className={cn(
            "font-display font-bold leading-tight text-text",
            passage ? "text-[22px]" : "text-[26px] sm:text-[30px]",
          )}
        >
          {prompt}
        </p>

        <div
          role={isMulti ? "group" : "radiogroup"}
          aria-labelledby={`q-${currentQ.id}`}
          className="mt-7 grid gap-3.5"
        >
          {currentQ.options.map((opt, idx) => {
            const isSelected = selectedOptions.includes(opt.id);
            const letter = String.fromCharCode(65 + idx);

            return (
              <button
                key={opt.id}
                type="button"
                role={isMulti ? "checkbox" : "radio"}
                aria-checked={isSelected}
                onClick={() => handleSelectOption(opt.id)}
                style={{ "--i": idx } as React.CSSProperties}
                className={cn(
                  "animate-plop clay-press flex min-h-16 w-full items-center gap-4 rounded-lg border-[3px] p-3 pr-4 text-left",
                  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30",
                  isSelected
                    ? "border-primary bg-primary/8 shadow-sm"
                    : "border-transparent bg-surface-2/70 hover:bg-surface-2",
                )}
              >
                <span
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-md font-display text-xl font-extrabold text-text clay-fill",
                    LETTER_CLAYS[idx % LETTER_CLAYS.length],
                  )}
                  aria-hidden
                >
                  {letter}
                </span>
                <span
                  className={cn(
                    "flex-1 text-body-lg font-bold",
                    isSelected ? "text-primary" : "text-text",
                  )}
                >
                  {opt.content}
                </span>
                {/* Fixed state cell: empty ring → filled check. */}
                <span
                  aria-hidden
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center border-[3px]",
                    isMulti ? "rounded-md" : "rounded-full",
                    isSelected
                      ? "animate-pop border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface",
                  )}
                >
                  {isSelected && <Check className="size-5" strokeWidth={3.5} />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-8 flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={currentIdx === 0}
            onClick={() => goTo(currentIdx - 1)}
          >
            <ArrowLeft className="size-5" strokeWidth={2.75} aria-hidden />
            <span className="hidden sm:inline">Câu trước</span>
            <span className="sr-only sm:hidden">Câu trước</span>
          </Button>

          {!isLast ? (
            <Button type="button" size="lg" onClick={() => goTo(currentIdx + 1)}>
              Câu tiếp theo
              <ArrowRight className="size-5" strokeWidth={2.75} aria-hidden />
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              variant="success"
              loading={isSubmitting}
              onClick={handleTriggerSubmit}
            >
              <Send className="size-5" strokeWidth={2.5} aria-hidden />
              Nộp bài thi
            </Button>
          )}
        </div>
      </section>

      {/* Question map */}
      <nav aria-label="Danh sách câu hỏi" className="rounded-xl bg-surface p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-text">Bản đồ câu hỏi</h2>
          {!isLast && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              loading={isSubmitting}
              onClick={handleTriggerSubmit}
              className="text-primary"
            >
              <Send className="size-4" strokeWidth={2.5} aria-hidden />
              Nộp bài sớm
            </Button>
          )}
        </div>

        <ol className="flex flex-wrap gap-2.5">
          {questions.map((q, idx) => {
            const isAnswered = (answers[q.id]?.length || 0) > 0;
            const isCurrent = idx === currentIdx;
            return (
              <li key={q.id}>
                <button
                  type="button"
                  onClick={() => goTo(idx)}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={`Câu ${idx + 1}${isAnswered ? ", đã trả lời" : ", chưa trả lời"}`}
                  className={cn(
                    "clay-press relative flex size-12 items-center justify-center rounded-md font-display text-lg font-extrabold",
                    "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30",
                    isAnswered
                      ? "bg-primary text-primary-foreground clay-fill"
                      : "bg-surface-2 text-text-muted hover:text-text",
                    isCurrent && "ring-[3px] ring-secondary ring-offset-2 ring-offset-surface",
                  )}
                >
                  {idx + 1}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <Dialog
        open={showConfirm}
        onClose={() => setShowConfirm(false)}
        icon={
          <DialogIcon tone="warning">
            <AlertCircle strokeWidth={2.5} />
          </DialogIcon>
        }
        title="Còn câu chưa trả lời"
        description={
          <>
            Bạn mới trả lời{" "}
            <span className="tabular font-extrabold text-text">
              {answeredCount}/{totalQ}
            </span>{" "}
            câu. Nộp bài ngay bây giờ chứ?
          </>
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              data-autofocus
              onClick={() => setShowConfirm(false)}
            >
              Làm tiếp
            </Button>
            <Button type="button" variant="success" loading={isSubmitting} onClick={performSubmit}>
              Vẫn nộp bài
            </Button>
          </>
        }
      />
    </div>
  );
}
