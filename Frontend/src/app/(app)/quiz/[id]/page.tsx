"use client";

import { CourseNav } from "@/components/feature/course-nav";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/components/ui/back-link";
import { EmptyState, LoadingState } from "@/components/ui/state";
import { QuizRunner } from "@/components/feature/quiz-runner";
import { QuizResult } from "@/components/feature/quiz-result";
import { useLessonQuiz, useSubmitQuiz } from "@/hooks/use-quiz";
import { useToast } from "@/hooks/use-toast";
import type { AnswerSubmit, QuizSubmitResponse } from "@/types/quiz";

export default function QuizPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;
  const toast = useToast();

  const [result, setResult] = React.useState<QuizSubmitResponse | null>(null);

  const { data: quiz, isLoading, isError, refetch } = useLessonQuiz(id);
  const submitMutation = useSubmitQuiz(quiz?.id || id);

  async function handleSubmit(answers: AnswerSubmit[], durationSeconds: number) {
    if (!quiz) return;
    try {
      const response = await submitMutation.mutateAsync({
        answers,
        duration_seconds: durationSeconds,
      });
      setResult(response);
      toast.success("Nộp bài thi thành công!");
    } catch {
      toast.error("Không thể nộp bài thi. Vui lòng kiểm tra lại kết nối.");
    }
  }

  if (isLoading) {
    return <LoadingState label="Đang chuẩn bị câu hỏi..." />;
  }

  if (isError || !quiz || quiz.questions.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={HelpCircle}
          title="Bài học này chưa có quiz"
          description="Câu hỏi đang được cập nhật, hoặc hệ thống chưa tải được. Bạn thử lại sau nhé."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="outline" onClick={() => router.back()}>
                <ChevronLeft className="size-5" strokeWidth={2.75} aria-hidden />
                Quay lại
              </Button>
              <Button onClick={() => refetch()}>Thử tải lại</Button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <BackLink href={`/lessons/${quiz.lesson_id}`}>Quay lại bài học</BackLink>

      {result ? (
        <>
          <CourseNav id={quiz.lesson_id} />
          <QuizResult quiz={quiz} result={result} onRetry={() => setResult(null)} />
        </>
      ) : (
        <QuizRunner quiz={quiz} onSubmit={handleSubmit} isSubmitting={submitMutation.isPending} />
      )}
    </div>
  );
}
