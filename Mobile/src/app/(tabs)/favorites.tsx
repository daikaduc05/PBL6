import { FlatList, RefreshControl } from "react-native";
import { LessonCard } from "@/components/feature";
import { Empty, ErrorView, Loading, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useFavorites } from "@/lib/queries";
import { formatDate } from "@/lib/theme";

export default function FavoritesScreen() {
  const fav = useFavorites();
  if (fav.isLoading) return <Loading />;
  if (fav.isError) return <ErrorView message={errorMessage(fav.error)} onRetry={() => fav.refetch()} />;

  return (
    <FlatList
      style={ui.screen}
      contentContainerStyle={[ui.content, { flexGrow: 1 }]}
      data={fav.data?.items ?? []}
      keyExtractor={(l) => l.id}
      renderItem={({ item }) => (
        <LessonCard lesson={item} subtitle={item.favorited_at ? `Đã lưu ngày ${formatDate(item.favorited_at)}` : undefined} />
      )}
      ListEmptyComponent={<Empty title="Chưa có bài học yêu thích" hint="Bấm biểu tượng trái tim trong bài học để lưu lại." />}
      refreshControl={<RefreshControl refreshing={fav.isRefetching} onRefresh={() => void fav.refetch()} />}
    />
  );
}
