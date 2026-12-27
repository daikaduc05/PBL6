"use client";

import * as React from "react";
import { BookOpen, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SearchField } from "@/components/ui/search-field";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/state";
import { RecommendedLessons } from "@/components/coach/recommended-lessons";
import { CategoryFilter } from "@/components/feature/category-filter";
import { LevelFilter } from "@/components/feature/level-filter";
import { LessonCard } from "@/components/feature/lesson-card";
import { useCategories } from "@/hooks/use-categories";
import { useLessons } from "@/hooks/use-lessons";
import { useProfile } from "@/hooks/use-profile";
import type { LessonLevel } from "@/types/content";

export default function CategoriesPage() {
  const [selectedCategory, setSelectedCategory] = React.useState<string | null>(null);
  const [selectedLevel, setSelectedLevel] = React.useState<LessonLevel | "all">("all");
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [debouncedQuery, setDebouncedQuery] = React.useState<string>("");

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { data: categories = [], isLoading: isLoadingCategories } = useCategories();
  const { data: profile } = useProfile();

  const {
    data: lessonsData,
    isLoading: isLoadingLessons,
    isError: isLessonsError,
    refetch,
  } = useLessons({
    category_id: selectedCategory ?? undefined,
    level: selectedLevel,
    q: debouncedQuery || undefined,
  });

  const lessons = lessonsData?.items ?? [];
  const isUserVip = Boolean(profile?.is_vip);
  const hasFilters = selectedCategory !== null || selectedLevel !== "all" || searchQuery !== "";

  function handleResetFilters() {
    setSelectedCategory(null);
    setSelectedLevel("all");
    setSearchQuery("");
  }

  return (
    <div className="space-y-10">
      <PageHeader
        title="Khám phá bài học"
        description="Chọn chủ đề và cấp độ phù hợp để luyện ngữ pháp, từ vựng và làm trắc nghiệm."
      />

      {!hasFilters && <RecommendedLessons />}

      {/* Search + filters */}
      <section aria-label="Bộ lọc bài học" className="space-y-6">
        <SearchField
          size="lg"
          value={searchQuery}
          onChange={setSearchQuery}
          label="Tìm bài học"
          placeholder="Tìm bài học, ví dụ: TOEIC, thì hiện tại..."
        />

        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-text">Chủ đề</h2>
          {isLoadingCategories ? (
            <div className="flex flex-wrap gap-2.5" aria-hidden>
              {["w-36", "w-28", "w-24", "w-28", "w-20", "w-40"].map((w, i) => (
                <Skeleton key={i} className={`h-11 rounded-full ${w}`} />
              ))}
            </div>
          ) : (
            <CategoryFilter
              categories={categories}
              selectedCategoryId={selectedCategory}
              onSelectCategory={setSelectedCategory}
            />
          )}
        </div>

        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-text">Cấp độ</h2>
          <LevelFilter value={selectedLevel} onChange={setSelectedLevel} />
        </div>
      </section>

      {/* Results */}
      <section aria-labelledby="lesson-list-title" className="space-y-5">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h2 id="lesson-list-title" className="text-h2 text-text">
            {isLoadingLessons ? (
              "Danh sách bài học"
            ) : (
              <>
                <span className="tabular">{lessons.length}</span> bài học
              </>
            )}
          </h2>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={handleResetFilters}>
              <RotateCcw className="size-4" strokeWidth={2.5} aria-hidden />
              Đặt lại bộ lọc
            </Button>
          )}
        </div>

        {isLoadingLessons ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <Skeleton key={idx} className="h-[300px]" />
            ))}
          </div>
        ) : isLessonsError ? (
          <ErrorState
            title="Không tải được danh sách bài học"
            description="Kiểm tra kết nối mạng rồi thử lại nhé."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                <RotateCcw className="size-4" strokeWidth={2.5} aria-hidden />
                Thử lại
              </Button>
            }
          />
        ) : lessons.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Chưa tìm thấy bài học phù hợp"
            description="Thử từ khoá khác hoặc chọn chủ đề và cấp độ khác."
            action={<Button onClick={handleResetFilters}>Xem tất cả bài học</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {lessons.map((lesson, i) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                index={i}
                locked={lesson.access === "vip" && profile !== undefined && !isUserVip}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
