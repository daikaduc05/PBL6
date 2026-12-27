"use client";

import { CourseNav } from "@/components/feature/course-nav";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, Calendar, ArrowRight, Headphones, Puzzle } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { Button } from "@/components/ui/button";
import { VipBadge } from "@/components/ui/badge";
import { ErrorState, Skeleton } from "@/components/ui/state";
import { AudioPlayer } from "@/components/feature/audio-player";
import { FavoriteButton } from "@/components/feature/favorite-button";
import { LessonComments } from "@/components/feature/lesson-comments";
import { LessonBody } from "@/components/feature/lesson-body";
import { LevelPips } from "@/components/feature/lesson-card";
import { VipGate } from "@/components/feature/vip-gate";
import { useLesson, useLessonMedia } from "@/hooks/use-lesson";
import { useProfile } from "@/hooks/use-profile";
import { levelInfo } from "@/lib/lesson";
import { cn, formatDate } from "@/lib/utils";

export default function LessonDetailPage() {
  const params = useParams<{ id: string }>();
  const lessonId = params.id;

  const { data: lesson, isLoading, isError } = useLesson(lessonId);
  const { data: mediaList = [] } = useLessonMedia(lessonId);
  const { data: profile } = useProfile();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6" role="status" aria-label="Đang tải bài học">
        <Skeleton className="h-11 w-44 rounded-full" />
        <Skeleton className="h-56" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (isError || !lesson) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <ErrorState
          title="Không tìm thấy bài học"
          description="Bài học không tồn tại hoặc chưa được xuất bản."
          action={
            <Button asChild variant="outline">
              <Link href="/categories">
                <ChevronLeft className="size-5" strokeWidth={2.5} aria-hidden />
                Quay lại danh sách
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const info = levelInfo(lesson.level);
  const isLessonVip = lesson.access === "vip";
  // Staff read VIP lessons too: they write them and moderate the comments.
  const canReadVip =
    Boolean(profile?.is_vip) || profile?.role === "ADMIN" || profile?.role === "EDITOR";
  const audioMedia = mediaList.find((m) => m.kind === "audio");
  const imageMedia = mediaList.filter((m) => m.kind === "image");

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <BackLink href="/categories">Tất cả bài học</BackLink>
      <CourseNav id={lesson.id} />

      {/* Title piece: the lesson's level colour as a big clay slab. */}
      <header
        className={cn(
          "animate-plop relative overflow-hidden rounded-xl p-6 text-text clay-fill sm:p-10",
          info.clay,
        )}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full bg-white/20"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-14 right-24 size-28 rounded-full bg-white/15"
        />
        <div className="relative space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-white/70 px-4 py-2">
                <LevelPips level={lesson.level} />
              </span>
              {isLessonVip && <VipBadge />}
            </div>
            <FavoriteButton lessonId={lesson.id} onClay />
          </div>

          <h1 className="text-h1 text-text">{lesson.title}</h1>

          <p className="inline-flex items-center gap-2 text-body-sm font-bold text-text/75">
            <Calendar className="size-4" strokeWidth={2.5} aria-hidden />
            Đăng ngày {formatDate(lesson.created_at)}
          </p>
        </div>
      </header>

      {isLessonVip && !canReadVip ? (
        <VipGate isVip={false}>
          <div />
        </VipGate>
      ) : (
        <>
          {audioMedia && (
            <section aria-labelledby="audio-section-title" className="space-y-3">
              <h2 id="audio-section-title" className="flex items-center gap-3 text-h3 text-text">
                <span className="flex size-10 items-center justify-center rounded-md bg-clay-sky text-white clay-fill">
                  <Headphones className="size-5" strokeWidth={2.5} aria-hidden />
                </span>
                Luyện nghe
              </h2>
              <AudioPlayer src={audioMedia.cdn_url} title={`Audio: ${lesson.title}`} />
            </section>
          )}

          {imageMedia.length > 0 && (
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Hình minh hoạ">
              {imageMedia.map((img) => (
                <div key={img.id} className="overflow-hidden rounded-lg bg-surface shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.cdn_url}
                    alt={`Hình minh hoạ cho bài ${lesson.title}`}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
              ))}
            </section>
          )}

          <section
            aria-label="Nội dung bài học"
            className="animate-rise-in rounded-xl bg-surface p-6 shadow-sm sm:p-10"
          >
            {lesson.body ? (
              <LessonBody markdown={lesson.body} />
            ) : (
              <p className="text-body-lg text-text-muted">
                Nội dung chi tiết bài học đang được biên soạn.
              </p>
            )}
          </section>

          {/* Quiz call to action: the next step, as the loudest piece. */}
          <section
            aria-labelledby="quiz-cta-title"
            className="relative overflow-hidden rounded-xl bg-primary p-6 text-primary-foreground shadow-primary sm:p-10"
          >
            <span
              aria-hidden
              className="animate-float pointer-events-none absolute -right-6 -top-8 size-28 rounded-lg bg-secondary [--r:14deg]"
            />
            <span
              aria-hidden
              className="animate-float pointer-events-none absolute bottom-[-30px] right-28 size-20 rounded-full bg-clay-bubblegum [animation-delay:-2s]"
            />
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-md space-y-2">
                <div className="flex size-14 -rotate-6 items-center justify-center rounded-lg bg-surface text-primary shadow-sm">
                  <Puzzle className="size-8" strokeWidth={2.25} aria-hidden />
                </div>
                <h2 id="quiz-cta-title" className="text-h2">
                  Học xong rồi? Làm quiz thôi!
                </h2>
                <p className="text-body text-primary-foreground/85">
                  Trắc nghiệm ngắn để củng cố kiến thức. Điểm của bạn được lưu vào mục Tiến độ.
                </p>
              </div>

              <Button
                asChild
                size="lg"
                variant="outline"
                className="self-start border-transparent text-primary sm:self-center"
              >
                <Link href={`/quiz/${lesson.id}`}>
                  Bắt đầu quiz
                  <ArrowRight className="size-5" strokeWidth={2.75} aria-hidden />
                </Link>
              </Button>
            </div>
          </section>

          <LessonComments lessonId={lesson.id} viewer={profile} />
        </>
      )}
    </article>
  );
}
