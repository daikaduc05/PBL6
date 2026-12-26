// Course roadmaps, the same data and rules as Frontend/src/lib/courses.ts.
// courses.json is a copy of Frontend/src/lib/courses.json: update both
// together when the roadmap changes.
import courses from "./courses.json";
import type { HistoryItem } from "@/types/api";

export { courses };
export type Course = (typeof courses)[number];
export const perWeek = 3;
export const passScore = 80;

export const COURSE_GOALS: Record<string, string> = {
  "toeic-450": "Nghe câu hỏi ngắn, đọc thông báo và nắm ngữ pháp cơ bản.",
  "toeic-700": "Xử lý hội thoại công việc, email và đối chiếu nhiều tài liệu.",
  "toeic-900": "Suy luận hàm ý, phân tích điều khoản và ngoại lệ.",
  "ielts-beginner": "Làm quen bốn kỹ năng qua các chủ đề đời thường.",
  "ielts-55": "Luyện từng dạng đề, kể chuyện và triển khai đoạn văn.",
  "ielts-70": "Phân tích số liệu, phản biện và đánh giá bằng chứng.",
};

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
