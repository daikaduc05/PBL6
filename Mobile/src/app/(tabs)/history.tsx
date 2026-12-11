import { router } from "expo-router";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { LevelBadge } from "@/components/feature";
import { Card, Empty, ErrorView, Loading, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useHistory } from "@/lib/queries";
import { colors, formatDateTime, space } from "@/lib/theme";

function scoreColor(score: number) {
  if (score >= 80) return colors.success;
  if (score >= 50) return colors.warning;
  return colors.danger;
}

export default function HistoryScreen() {
  const history = useHistory();
  if (history.isLoading) return <Loading />;
  if (history.isError) return <ErrorView message={errorMessage(history.error)} onRetry={() => history.refetch()} />;

  const items = [...(history.data ?? [])].sort((a, b) => b.completed_at.localeCompare(a.completed_at));

  return (
    <FlatList
      style={ui.screen}
      contentContainerStyle={[ui.content, { flexGrow: 1 }]}
      data={items}
      keyExtractor={(h) => h.id}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push(`/lessons/${item.lesson_id}`)}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
            <View style={{ flex: 1, gap: space(1.5) }}>
              {item.level ? <LevelBadge level={item.level} /> : null}
              <Text style={ui.h3} numberOfLines={2}>
                {item.lesson_title ?? "Bài học"}
              </Text>
              <Text style={ui.muted}>{formatDateTime(item.completed_at)}</Text>
            </View>
            <Text style={{ fontSize: 22, fontWeight: "700", color: scoreColor(item.highest_score) }}>
              {Math.round(item.highest_score)}
            </Text>
          </Card>
        </Pressable>
      )}
      ListHeaderComponent={items.length ? <Text style={ui.muted}>Điểm cao nhất của mỗi bài kiểm tra bạn đã làm.</Text> : undefined}
      ListEmptyComponent={<Empty title="Bạn chưa làm bài kiểm tra nào" hint="Mở một bài học và bấm “Làm bài kiểm tra”." />}
      refreshControl={<RefreshControl refreshing={history.isRefetching} onRefresh={() => void history.refetch()} />}
    />
  );
}
