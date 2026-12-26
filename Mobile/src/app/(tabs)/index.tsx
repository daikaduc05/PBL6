import * as React from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, Text, View } from "react-native";
import { LessonCard } from "@/components/feature";
import { Button, Chip, Empty, ErrorView, Loading, Page, PageHeader, SearchField, styles as ui } from "@/components/ui";
import { Plop } from "@/components/motion";
import { errorMessage } from "@/lib/api";
import { useCategories, useLessons, useProfile, type LessonFilter } from "@/lib/queries";
import { LEVELS, colors, space } from "@/lib/theme";
import type { CategoryTree, LessonLevel } from "@/types/api";

const LEVEL_OPTIONS: (LessonLevel | "all")[] = ["all", "easy", "medium", "hard"];

function flatten(tree: CategoryTree[], depth = 0): { id: string; name: string }[] {
  return tree.flatMap((c) => [
    { id: c.id, name: depth ? `· ${c.name}` : c.name },
    ...flatten(c.children ?? [], depth + 1),
  ]);
}

export default function LessonsScreen() {
  const { data: categories } = useCategories();
  const { data: profile } = useProfile();
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<LessonFilter>({ level: "all" });

  // Debounce the search box so every keystroke isn't a request.
  React.useEffect(() => {
    const t = setTimeout(() => setFilter((f) => ({ ...f, q: search.trim() || undefined })), 400);
    return () => clearTimeout(t);
  }, [search]);

  const lessons = useLessons(filter);
  const items = lessons.data?.pages.flatMap((p) => p.items) ?? [];
  const cats = React.useMemo(() => flatten(categories ?? []), [categories]);
  const hasFilters = Boolean(filter.category_id) || filter.level !== "all" || search !== "";
  const isVip = Boolean(profile?.is_vip);

  function reset() {
    setSearch("");
    setFilter({ level: "all" });
  }

  const header = (
    <View style={{ gap: space(4), paddingBottom: space(1) }}>
      <PageHeader
        title="Khám phá bài học"
        description="Chọn chủ đề và cấp độ phù hợp để luyện ngữ pháp, từ vựng và làm trắc nghiệm."
      />
      <SearchField value={search} onChangeText={setSearch} placeholder="Tìm bài học, ví dụ: TOEIC, thì hiện tại..." />

      <View style={{ gap: space(2) }}>
        <Text style={ui.h3}>Chủ đề</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space(2.5), paddingVertical: space(1.5), paddingHorizontal: 2 }}
        >
          <Chip
            label="Tất cả chủ đề"
            active={!filter.category_id}
            onPress={() => setFilter((f) => ({ ...f, category_id: undefined }))}
          />
          {cats.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              active={filter.category_id === c.id}
              onPress={() => setFilter((f) => ({ ...f, category_id: c.id }))}
            />
          ))}
        </ScrollView>
      </View>

      <View style={{ gap: space(2) }}>
        <Text style={ui.h3}>Cấp độ</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space(2.5), paddingVertical: space(1.5), paddingHorizontal: 2 }}
        >
          {LEVEL_OPTIONS.map((key) => (
            <Chip
              key={key}
              label={key === "all" ? "Mọi cấp độ" : LEVELS[key]!.label}
              dot={key === "all" ? undefined : LEVELS[key]!.clay}
              active={filter.level === key}
              onPress={() => setFilter((f) => ({ ...f, level: key }))}
            />
          ))}
        </ScrollView>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 }}>
        <Text style={ui.h2}>{lessons.isLoading ? "Danh sách bài học" : `${items.length} bài học`}</Text>
        {hasFilters ? <Button title="Đặt lại" icon="refresh" variant="ghost" size="sm" onPress={reset} /> : null}
      </View>
    </View>
  );

  return (
    <Page>
      <FlatList
        style={ui.screen}
        contentContainerStyle={[ui.content, { flexGrow: 1 }]}
        data={items}
        keyExtractor={(l) => l.id}
        renderItem={({ item, index }) => (
          <Plop index={index}>
            <LessonCard lesson={item} locked={item.access === "vip" && profile !== undefined && !isVip} />
          </Plop>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={
          lessons.isLoading ? (
            <Loading />
          ) : lessons.isError ? (
            <ErrorView
              title="Không tải được danh sách bài học"
              message={errorMessage(lessons.error)}
              onRetry={() => lessons.refetch()}
            />
          ) : (
            <Empty
              title="Chưa tìm thấy bài học phù hợp"
              hint="Thử từ khoá khác hoặc chọn chủ đề và cấp độ khác."
              action={<Button title="Xem tất cả bài học" onPress={reset} />}
            />
          )
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => lessons.hasNextPage && !lessons.isFetchingNextPage && lessons.fetchNextPage()}
        ListFooterComponent={lessons.isFetchingNextPage ? <ActivityIndicator color={colors.primary} /> : undefined}
        refreshControl={
          <RefreshControl
            refreshing={lessons.isRefetching && !lessons.isFetchingNextPage}
            onRefresh={() => void lessons.refetch()}
          />
        }
        keyboardShouldPersistTaps="handled"
      />
    </Page>
  );
}
