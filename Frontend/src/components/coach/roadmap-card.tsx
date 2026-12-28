"use client";

import Link from "next/link";
import { Check, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRoadmap, useSaveRoadmap } from "@/hooks/use-roadmap";
import type { ProposedRoadmap } from "@/types/coach";

const SHOWN = 5;

/** A roadmap Leo proposes. Nothing is saved until the learner agrees. */
export function RoadmapCard({ proposal }: { proposal: ProposedRoadmap }) {
  const { data: current } = useRoadmap();
  const save = useSaveRoadmap();
  const ids = proposal.lessons.map((l) => l.lesson_id);
  const isCurrent =
    current?.goal === proposal.goal &&
    current.lessons.map((l) => l.lesson_id).join() === ids.join();
  const rest = proposal.lessons.slice(SHOWN);

  return (
    <section
      aria-label={`Lộ trình đề xuất: ${proposal.goal}`}
      className="space-y-3 rounded-lg border-2 border-primary/30 p-4 text-body-sm text-text"
    >
      <h3 className="flex items-center gap-2 font-display text-lg font-bold">
        <Route className="size-5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
        {proposal.goal}
      </h3>
      <ol className="list-decimal space-y-1 pl-6">
        {proposal.lessons.slice(0, SHOWN).map((l) => (
          <li key={l.lesson_id}>{l.title}</li>
        ))}
      </ol>
      {rest.length > 0 && (
        <details>
          <summary className="cursor-pointer py-1 font-bold text-primary">
            Xem thêm {rest.length} bài
          </summary>
          <ol start={SHOWN + 1} className="list-decimal space-y-1 pl-6 pt-1">
            {rest.map((l) => (
              <li key={l.lesson_id}>{l.title}</li>
            ))}
          </ol>
        </details>
      )}
      {isCurrent ? (
        <p className="flex flex-wrap items-center gap-2 font-bold" role="status">
          <Check className="size-5 text-primary" strokeWidth={3} aria-hidden /> Đã lưu.
          <Link href="/roadmap" className="text-primary underline">
            Xem lộ trình
          </Link>
        </p>
      ) : (
        <>
          {current && (
            <p className="text-text-muted">Sẽ thay lộ trình “{current.goal}” bạn đang theo.</p>
          )}
          <Button
            size="sm"
            loading={save.isPending}
            onClick={() => save.mutate({ goal: proposal.goal, lesson_ids: ids })}
          >
            Dùng lộ trình này
          </Button>
          {save.isError && (
            <p role="alert" className="font-semibold text-danger">
              {save.error.message}
            </p>
          )}
        </>
      )}
    </section>
  );
}
