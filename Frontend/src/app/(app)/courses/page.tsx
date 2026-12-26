"use client";

import Link from "next/link";
import { ArrowRight, GraduationCap } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { useHistory } from "@/hooks/use-history";
import { courses, progress, perWeek } from "@/lib/courses";

const goals: Record<string, string> = {
  "toeic-450": "Nghe câu hỏi ngắn, đọc thông báo và nắm ngữ pháp cơ bản.",
  "toeic-700": "Xử lý hội thoại công việc, email và đối chiếu nhiều tài liệu.",
  "toeic-900": "Suy luận hàm ý, phân tích điều khoản và ngoại lệ.",
  "ielts-beginner": "Làm quen bốn kỹ năng qua các chủ đề đời thường.",
  "ielts-55": "Luyện từng dạng đề, kể chuyện và triển khai đoạn văn.",
  "ielts-70": "Phân tích số liệu, phản biện và đánh giá bằng chứng.",
};

export default function CoursesPage() {
  const history = useHistory();
  return (
    <div className="space-y-10">
      <PageHeader
        title="Khóa học"
        description="Chọn mục tiêu phù hợp với bạn. Mỗi tuần học ba bài theo thứ tự và làm quiz để lưu tiến độ."
      />
      {history.isError && (
        <p role="alert">Chưa tải được tiến độ. Bạn vẫn có thể mở từng khóa học.</p>
      )}
      {["toeic", "ielts"].map((track) => (
        <section key={track} className="space-y-4">
          <h2 className="text-h2 flex items-center gap-3">
            <GraduationCap aria-hidden /> Lộ trình {track.toUpperCase()}
          </h2>
          <div className="grid gap-5 md:grid-cols-3">
            {courses
              .filter((c) => c.track === track)
              .map((course, i) => {
                const { completed, current } = progress(course, history.data ?? []);
                const count = course.lessons.length;
                return (
                  <Card key={course.slug} className="overflow-hidden">
                    <Link
                      href={`/courses/${course.slug}`}
                      className="group flex h-full flex-col hover:bg-primary/5"
                    >
                      <div
                        className={`p-5 text-text ${["bg-clay-mint", "bg-clay-tangerine", "bg-clay-bubblegum"][i]}`}
                      >
                        <p className="text-sm font-bold">
                          Chặng 0{i + 1} · {count / perWeek} tuần
                        </p>
                        <h3 className="text-h2 mt-1">{course.name}</h3>
                      </div>
                      <div className="flex flex-1 flex-col gap-4 p-5">
                        <p className="flex-1 text-text-muted">{goals[course.slug]}</p>
                        {history.data ? (
                          <>
                            <progress
                              className="h-2 w-full accent-primary"
                              value={completed}
                              max={count}
                              aria-label={course.name}
                            />
                            <span className="text-sm">
                              {completed}/{count} bài đạt{" "}
                              {current && `· Tiếp theo bài ${current.number}`}
                            </span>
                          </>
                        ) : (
                          <span>{count} bài học</span>
                        )}
                        <span className="flex items-center justify-between font-bold text-primary">
                          Xem lộ trình{" "}
                          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
                        </span>
                      </div>
                    </Link>
                  </Card>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}
