"use client";

import * as React from "react";
import Link from "next/link";
import { Check, ChevronRight, MessageCircle, Route } from "lucide-react";
import { VipBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, Skeleton } from "@/components/ui/state";
import { useDeleteRoadmap, useRoadmap, useSaveRoadmap } from "@/hooks/use-roadmap";
import { askLeo } from "@/lib/ask-leo";
import { courseGoals, courses, passScore } from "@/lib/courses";
import type { Roadmap } from "@/types/coach";

export default function RoadmapPage() {
  const { data: roadmap, isLoading, isError, refetch } = useRoadmap();

  if (isLoading) {
    return (
      <div
        className="mx-auto max-w-3xl space-y-6"
        role="status"
        aria-label="Đang tải lộ trình của bạn"
      >
        <Skeleton className="h-24" />
        <Skeleton className="h-40" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (isError) {
    return (
      <ErrorState
        title="Chưa tải được lộ trình"
        description="Bạn thử lại sau ít phút nhé."
        action={
          <Button variant="outline" onClick={() => refetch()}>
            Tải lại
          </Button>
        }
      />
    );
  }
  return roadmap ? <MyRoadmap roadmap={roadmap} /> : <ChooseGoal />;
}

function ChooseGoal() {
  const save = useSaveRoadmap();
  const [goal, setGoal] = React.useState("");

  return (
    <div className="space-y-10">
      <PageHeader
        title="Lộ trình của bạn"
        description="Đặt mục tiêu, nhận thứ tự bài học và theo dõi tiến độ tới đích."
      />

      <Card className="p-5 sm:p-6">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            askLeo(`Mục tiêu của mình: ${goal.trim()}. Đề xuất lộ trình học cho mình nhé.`);
          }}
        >
          <h2 className="flex flex-wrap items-center gap-3 text-h2 text-text">
            Để Leo lập riêng cho bạn <VipBadge />
          </h2>
          <p className="text-body text-text-muted">
            Leo dựa vào điểm và bài bạn đã học để chọn bài. Bạn đồng ý thì lộ trình mới được lưu.
          </p>
          <div className="space-y-2">
            <Label htmlFor="goal">Mục tiêu của bạn</Label>
            <Input
              id="goal"
              value={goal}
              maxLength={200}
              placeholder="Ví dụ: TOEIC 700 trong 3 tháng, mình yếu ngữ pháp"
              onChange={(e) => setGoal(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={!goal.trim()}>
            <MessageCircle className="size-5" strokeWidth={2.5} aria-hidden />
            Hỏi Leo
          </Button>
        </form>
      </Card>

      <section className="space-y-4" aria-labelledby="ready-made">
        <h2 id="ready-made" className="text-h2 text-text">
          Hoặc chọn lộ trình có sẵn
        </h2>
        {save.isError && (
          <p role="alert" className="font-semibold text-danger">
            {save.error.message}
          </p>
        )}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <li key={course.slug}>
              <Card className="flex h-full flex-col gap-3 p-5">
                <h3 className="text-h3 text-text">{course.name}</h3>
                <p className="flex-1 text-body-sm text-text-muted">{courseGoals[course.slug]}</p>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Chọn lộ trình ${course.name}`}
                  disabled={save.isPending}
                  onClick={() =>
                    save.mutate({ goal: course.name, lesson_ids: course.lessons.map((l) => l.id) })
                  }
                >
                  Chọn · {course.lessons.length} bài
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function MyRoadmap({ roadmap }: { roadmap: Roadmap }) {
  const remove = useDeleteRoadmap();
  const [confirming, setConfirming] = React.useState(false);
  const { lessons, completed } = roadmap;
  const index = lessons.findIndex((l) => l.lesson_id === roadmap.current_lesson_id);
  const current = lessons[index];
  const percent = lessons.length ? Math.round((100 * completed) / lessons.length) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <PageHeader
        title={roadmap.goal}
        description={`${lessons.length} bài theo thứ tự. Đạt từ ${passScore}% quiz để hoàn thành một bài.`}
      />

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between font-bold text-text">
          <span>
            {current || lessons.length === 0
              ? `Đã đạt ${completed}/${lessons.length} bài`
              : "Bạn đã hoàn thành lộ trình!"}
          </span>
          <span>{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Tiến độ lộ trình"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-3 overflow-hidden rounded-full bg-surface-2"
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <div className="flex flex-wrap gap-3">
          {current && (
            <Button asChild>
              <Link href={`/lessons/${current.lesson_id}`}>
                {current.score !== null ? "Ôn lại" : completed ? "Học tiếp" : "Bắt đầu"} bài{" "}
                {index + 1}
              </Link>
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() =>
              askLeo("Xem tiến độ lộ trình của mình và điều chỉnh lại cho phù hợp nhé.")
            }
          >
            <MessageCircle className="size-5" strokeWidth={2.5} aria-hidden />
            Nhờ Leo điều chỉnh
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(true)}>
            Đổi mục tiêu
          </Button>
        </div>
      </Card>

      <Card>
        <ol className="divide-y divide-border">
          {lessons.map((lesson, i) => (
            <li key={lesson.lesson_id}>
              <Link
                href={`/lessons/${lesson.lesson_id}`}
                aria-current={i === index ? "step" : undefined}
                className="flex items-center gap-3 rounded-md p-4 hover:bg-primary/5 aria-[current=step]:bg-primary/10"
              >
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-full font-bold text-text ${lesson.done ? "bg-clay-mint" : "bg-surface-2"}`}
                >
                  {lesson.done ? <Check aria-label="Đã đạt" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1 font-semibold text-text">
                  {lesson.title}
                  <span className="block text-sm font-normal text-text-muted">
                    {lesson.category_name}
                    {lesson.score !== null &&
                      ` · ${lesson.done ? "Đã đạt" : "Cần ôn lại"} · ${Math.round(lesson.score)}%`}
                  </span>
                </span>
                {lesson.access === "vip" && <VipBadge />}
                <ChevronRight className="size-5 shrink-0 text-text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      </Card>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        dismissible={!remove.isPending}
        icon={<Route className="size-6" aria-hidden />}
        title="Đổi mục tiêu?"
        description="Lộ trình hiện tại sẽ bị xoá để bạn chọn lộ trình mới. Điểm các bài đã học vẫn được giữ."
        footer={
          <>
            <Button
              variant="outline"
              disabled={remove.isPending}
              onClick={() => setConfirming(false)}
            >
              Giữ lại
            </Button>
            <Button
              variant="destructive"
              loading={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Xoá và chọn lại
            </Button>
          </>
        }
      >
        {remove.isError && (
          <p role="alert" className="font-semibold text-danger">
            {remove.error.message}
          </p>
        )}
      </Dialog>
    </div>
  );
}
