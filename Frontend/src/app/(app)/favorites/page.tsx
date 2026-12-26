"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, BookOpen, SearchX } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";
import { useProfile } from "@/hooks/use-profile";
import { LessonCard } from "@/components/feature/lesson-card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SearchField } from "@/components/ui/search-field";
import { EmptyState, Skeleton } from "@/components/ui/state";

export default function FavoritesPage() {
  const { data, isLoading } = useFavorites();
  const { data: profile } = useProfile();
  const [search, setSearch] = useState("");

  const items = data?.items || [];
  const filtered = items.filter((lesson) =>
    lesson.title.toLowerCase().includes(search.toLowerCase()),
  );
  const isUserVip = Boolean(profile?.is_vip);

  return (
    <div className="space-y-10">
      <PageHeader
        title="Bài học đã lưu"
        description="Những bài bạn đã đánh dấu để xem lại và ôn tập."
        actions={
          items.length > 0 ? (
            <SearchField
              value={search}
              onChange={setSearch}
              label="Tìm trong bài đã lưu"
              placeholder="Tìm trong bài đã lưu..."
              className="w-full sm:w-80"
            />
          ) : undefined
        }
      />

      {isLoading ? (
        <div
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label="Đang tải"
        >
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[300px]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="Chưa lưu bài nào"
          description="Bấm biểu tượng dấu trang trên một bài học để lưu vào đây và xem lại bất cứ lúc nào."
          action={
            <Button asChild size="lg">
              <Link href="/categories">
                <BookOpen className="size-5" strokeWidth={2.5} aria-hidden />
                Khám phá bài học
              </Link>
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Không có bài nào khớp"
          description={<>Không tìm thấy bài đã lưu nào với từ khoá &ldquo;{search}&rdquo;.</>}
          action={
            <Button variant="outline" onClick={() => setSearch("")}>
              Xoá từ khoá
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((lesson, i) => (
            <LessonCard
              key={lesson.id}
              lesson={lesson}
              index={i}
              locked={lesson.access === "vip" && profile !== undefined && !isUserVip}
            />
          ))}
        </div>
      )}
    </div>
  );
}
