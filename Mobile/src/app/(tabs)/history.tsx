import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as React from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { LevelPips } from "@/components/feature";
import { Plop } from "@/components/motion";
import {
  Button,
  Empty,
  ErrorView,
  Loading,
  Page,
  PageHeader,
  SearchField,
  StatTile,
  styles as ui,
} from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { passScore } from "@/lib/courses";
import { useHistory } from "@/lib/queries";
import { colors, fonts, formatDate, levelInfo, radius, shadow, space } from "@/lib/theme";

export default function HistoryScreen() {
  const history = useHistory();
  const [term, setTerm] = React.useState("");

  if (history.isLoading) return <Loading />;
  if (history.isError)
    return (
      <Page>
        <ErrorView message={errorMessage(history.error)} onRetry={() => history.refetch()} />
      </Page>
    );

  const attempts = history.data ?? [];
  const total = attempts.length;
  const avg = total ? Math.round(attempts.reduce((sum, a) => sum + a.highest_score, 0) / total) : 0;
  const passed = attempts.filter((a) => a.highest_score >= passScore).length;
  const q = term.trim().toLowerCase();
  const items = [...attempts]
    .filter((a) => !q || (a.lesson_title ?? "").toLowerCase().includes(q))
    .sort((a, b) => b.completed_at.localeCompare(a.completed_at));

  const header = (
    <View style={{ gap: space(4) }}>
      <PageHeader title="Tiến độ học tập" description="Xem lại điểm các bài quiz đã làm và ôn lại phần chưa vững." />
      <View style={{ flexDirection: "row", gap: space(2.5) }}>
        <StatTile icon="checkmark-done" label="Bài đã hoàn thành" value={total} bg={colors.primary} fg="#fff" />
        <StatTile
          icon="trending-up"
          label="Điểm trung bình"
          value={avg}
          suffix="/100"
          bg={colors.mint}
          fg={colors.text}
        />
        <StatTile
          icon="trophy"
          label={`Đạt từ ${passScore} điểm`}
          value={passed}
          bg={colors.secondary}
          fg={colors.secondaryForeground}
        />
      </View>
      {total ? (
        <>
          <Text style={[ui.h2, { marginTop: space(2) }]}>Bài đã làm</Text>
          <SearchField value={term} onChangeText={setTerm} placeholder="Tìm theo tên bài học" />
        </>
      ) : null}
    </View>
  );

  return (
    <Page>
      <FlatList
        style={ui.screen}
        contentContainerStyle={[ui.content, { flexGrow: 1 }]}
        data={items}
        keyExtractor={(h) => h.id}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => {
          const done = item.highest_score >= passScore;
          const info = item.level ? levelInfo(item.level) : null;
          return (
            <Plop index={index}>
              <Pressable
                onPress={() => router.push(`/lessons/${item.lesson_id}`)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    gap: space(3),
                    padding: space(4),
                    borderRadius: radius.lg,
                    backgroundColor: colors.surface,
                  },
                  pressed ? shadow.sm : shadow.md,
                ]}
              >
                <View
                  style={{
                    width: 6,
                    alignSelf: "stretch",
                    borderRadius: 3,
                    backgroundColor: info?.clay ?? colors.border,
                  }}
                />
                <View style={{ flex: 1, gap: space(1.5) }}>
                  {item.level ? <LevelPips level={item.level} color={info?.color} /> : null}
                  <Text style={ui.h3} numberOfLines={2}>
                    {item.lesson_title ?? "Bài học"}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space(1.5) }}>
                    <Ionicons name="calendar-outline" size={14} color={colors.textMuted} />
                    <Text style={ui.muted}>{formatDate(item.completed_at)}</Text>
                  </View>
                </View>
                <View style={{ alignItems: "center", gap: 2 }}>
                  <View
                    style={[
                      {
                        width: 60,
                        height: 60,
                        borderRadius: 30,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: done ? colors.mint : colors.tangerine,
                      },
                      shadow.fill,
                    ]}
                  >
                    <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 22, color: colors.text }}>
                      {Math.round(item.highest_score)}
                    </Text>
                  </View>
                  <Text style={[ui.caption, { color: done ? colors.success : colors.warning }]}>
                    {done ? "Đã đạt" : "Ôn lại"}
                  </Text>
                </View>
              </Pressable>
            </Plop>
          );
        }}
        ListEmptyComponent={
          total ? (
            <Empty title="Không có bài nào khớp" hint="Thử từ khoá khác." icon="search" />
          ) : (
            <Empty
              title="Bạn chưa làm bài quiz nào"
              hint="Mở một bài học và bấm “Bắt đầu quiz” để lưu điểm vào đây."
              icon="time"
              action={<Button title="Khám phá bài học" onPress={() => router.push("/")} />}
            />
          )
        }
        refreshControl={<RefreshControl refreshing={history.isRefetching} onRefresh={() => void history.refetch()} />}
        keyboardShouldPersistTaps="handled"
      />
    </Page>
  );
}
