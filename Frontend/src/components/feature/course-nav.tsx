import Link from "next/link";
import { locate, perWeek } from "@/lib/courses";

export function CourseNav({ id }: { id: string }) {
  const position = locate(id);
  if (!position) return null;
  const { course, index, previous, next } = position;
  const week = Math.floor(index / perWeek) + 1;
  return (
    <nav
      aria-label="Lộ trình khóa học"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface p-4 font-semibold text-primary shadow-sm"
    >
      <Link className="hover:underline" href={`/courses/${course.slug}#week-${week}`}>
        {course.name} · Tuần {week} · Bài {index + 1}/{course.lessons.length}
      </Link>
      <div className="flex gap-4">
        {previous && (
          <Link className="hover:underline" href={`/lessons/${previous.id}`}>
            ← Bài trước
          </Link>
        )}
        {next ? (
          <Link className="hover:underline" href={`/lessons/${next.id}`}>
            Bài tiếp →
          </Link>
        ) : (
          <Link className="hover:underline" href={`/courses/${course.slug}`}>
            Xem tiến độ →
          </Link>
        )}
      </div>
    </nav>
  );
}
