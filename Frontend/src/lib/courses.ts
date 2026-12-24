import courses from "./courses.json";
import type { HistoryItem } from "@/types/content";

export { courses };
export type Course = (typeof courses)[number];
export const perWeek = 3;
export const passScore = 80;

export function progress(course: Course, history: HistoryItem[]) {
  const scores = new Map(history.map((h) => [h.lesson_id, h.highest_score]));
  const units = course.lessons.map((lesson, i) => ({
    ...lesson,
    number: i + 1,
    score: scores.get(lesson.id),
    done: (scores.get(lesson.id) ?? 0) >= passScore,
  }));
  return {
    units,
    completed: units.filter((u) => u.done).length,
    current: units.find((u) => !u.done),
  };
}

export function locate(id: string) {
  const course = courses.find((c) => c.lessons.some((l) => l.id === id));
  if (!course) return;
  const index = course.lessons.findIndex((l) => l.id === id);
  return { course, index, previous: course.lessons[index - 1], next: course.lessons[index + 1] };
}

export function nextCourse(course: Course) {
  const track = courses.filter((c) => c.track === course.track);
  return track[track.findIndex((c) => c.slug === course.slug) + 1];
}
