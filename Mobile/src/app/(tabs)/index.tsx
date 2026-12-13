import Ionicons from "@expo/vector-icons/Ionicons";
import * as React from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { LessonCard } from "@/components/feature";
import { Chip, Empty, ErrorView, Loading, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useCategories, useLessons, type LessonFilter } from "@/lib/queries";
import { colors, space } from "@/lib/theme";
import type { CategoryTree, LessonLevel } from "@/types/api";

const LEVELS: { value: LessonLevel | "all"; label: string }[] = [
  { value: "all", label: "Tất cả cấp độ" },
  { value: "easy", label: "Cơ bản" },
  { value: "medium", label: "Trung bình" },
  { value: "hard", label: "Nâng cao" },
];

function flatten(tree: CategoryTree[], depth = 0): { id: string; name: string }[] {
  return tree.flatMap((c) => [
    { id: c.id, name: depth ? `· ${c.name}` : c.name },
    ...flatten(c.children ?? [], depth + 1),
  ]);
}

export default function LessonsScreen() {
  const { data: categories } = useCategories();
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

  const header = (
    <View style={{ gap: space(3), paddingBottom: space(1) }}>
      <View style={[ui.input, { flexDirection: "row", alignItems: "center", gap: space(2), paddingVertical: 0 }]}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm bài học..."
          placeholderTextColor={colors.textMuted}
          style={{ flex: 1, paddingVertical: space(3), fontSize: 15, color: colors.text }}
          returnKeyType="search"
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
        <Chip label="Tất cả danh mục" active={!filter.category_id} onPress={() => setFilter((f) => ({ ...f, category_id: undefined }))} />
        {cats.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            active={filter.category_id === c.id}
            onPress={() => setFilter((f) => ({ ...f, category_id: c.id }))}
          />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
        {LEVELS.map((l) => (
          <Chip key={l.value} label={l.label} active={filter.level === l.value} onPress={() => setFilter((f) => ({ ...f, level: l.value }))} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <FlatList
      style={ui.screen}
      contentContainerStyle={[ui.content, { flexGrow: 1 }]}
      data={items}
      keyExtractor={(l) => l.id}
      renderItem={({ item }) => <LessonCard lesson={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        lessons.isLoading ? (
          <Loading />
        ) : lessons.isError ? (
          <ErrorView message={errorMessage(lessons.error)} onRetry={() => lessons.refetch()} />
        ) : (
          <Empty title="Không có bài học phù hợp" hint="Thử đổi danh mục, cấp độ hoặc từ khoá tìm kiếm." />
        )
      }
      onEndReachedThreshold={0.4}
      onEndReached={() => lessons.hasNextPage && !lessons.isFetchingNextPage && lessons.fetchNextPage()}
      ListFooterComponent={lessons.isFetchingNextPage ? <ActivityIndicator color={colors.primary} /> : undefined}
      refreshControl={<RefreshControl refreshing={lessons.isRefetching && !lessons.isFetchingNextPage} onRefresh={() => void lessons.refetch()} />}
      keyboardShouldPersistTaps="handled"
    />
  );
}
