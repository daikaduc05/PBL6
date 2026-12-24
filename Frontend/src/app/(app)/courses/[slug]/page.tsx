"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { Check, ChevronRight } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { courses, nextCourse, passScore, perWeek, progress } from "@/lib/courses";
import { useHistory } from "@/hooks/use-history";

export default function RoadmapPage() {
  const { slug } = useParams<{ slug: string }>();
  const history = useHistory();
  const course = courses.find((c) => c.slug === slug);
  if (!course) notFound();
  const { units, current, completed } = progress(course, history.data ?? []);
  const next = nextCourse(course);
  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <BackLink href="/courses">Tất cả khóa học</BackLink>
      <PageHeader
        title={course.name}
        description={`${units.length / perWeek} tuần · ${units.length} bài. Đạt từ ${passScore}% quiz để hoàn thành một bài. Bạn có thể học lại bất cứ lúc nào.`}
      />
      {history.data ? (
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between font-bold">
            <span>
              {current ? `Đã đạt ${completed}/${units.length} bài` : "Đã hoàn thành khóa học!"}
            </span>
            <span>{Math.round((100 * completed) / units.length)}%</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(100 * completed) / units.length}%` }}
            />
          </div>
          {current ? (
            <Button asChild>
              <Link href={`/lessons/${current.id}`}>
                {current.score !== undefined ? "Ôn lại" : completed ? "Học tiếp" : "Bắt đầu"} bài{" "}
                {current.number}
              </Link>
            </Button>
          ) : (
            next && (
              <Button asChild>
                <Link href={`/courses/${next.slug}`}>Sang {next.name}</Link>
              </Button>
            )
          )}
        </Card>
      ) : history.isError ? (
        <Button variant="outline" onClick={() => history.refetch()}>
          Tải lại tiến độ
        </Button>
      ) : (
        <p>Đang tải tiến độ…</p>
      )}
      {Array.from({ length: Math.ceil(units.length / perWeek) }, (_, week) => {
        const group = units.slice(week * perWeek, (week + 1) * perWeek);
        return (
          <section key={week} className="scroll-mt-24 space-y-3" id={`week-${week + 1}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-h3">Tuần {week + 1}</h2>
              {history.data && (
                <span className="text-sm text-text-muted">
                  {group.filter((u) => u.done).length}/{group.length} bài đạt
                </span>
              )}
            </div>
            <Card className="divide-y divide-border">
              {group.map((unit) => (
                <Link
                  key={unit.id}
                  href={`/lessons/${unit.id}`}
                  aria-current={history.data && current === unit ? "step" : undefined}
                  className="flex items-center gap-3 rounded-md p-4 hover:bg-primary/5 aria-[current=step]:bg-primary/10"
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-full font-bold ${unit.done ? "bg-clay-mint" : "bg-surface-2"}`}
                  >
                    {unit.done ? (
                      <Check aria-label="Đã đạt" />
                    ) : (
                      String(unit.number).padStart(2, "0")
                    )}
                  </span>
                  <span className="flex-1 font-semibold">
                    {unit.title}
                    {unit.score !== undefined && (
                      <span className="block text-sm text-text-muted">
                        Bài {unit.number} · {unit.done ? "Đã đạt" : "Cần ôn lại"} ·{" "}
                        {Math.round(unit.score)}%
                      </span>
                    )}
                  </span>
                  <ChevronRight className="size-5 shrink-0" aria-hidden />
                </Link>
              ))}
            </Card>
          </section>
        );
      })}
    </div>
  );
}
