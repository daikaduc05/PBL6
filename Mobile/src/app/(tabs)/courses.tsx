import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Banner, Page, PageHeader, ProgressBar, styles as ui } from "@/components/ui";
import { Plop } from "@/components/motion";
import { COURSE_GOALS, courses, perWeek, progress } from "@/lib/courses";
import { useHistory } from "@/lib/queries";
import { colors, fonts, radius, shadow, space } from "@/lib/theme";

const STAGE_COLORS = [colors.mint, colors.tangerine, colors.bubblegum];

export default function CoursesScreen() {
  const history = useHistory();

  return (
    <Page>
      <ScrollView
        style={ui.screen}
        contentContainerStyle={ui.content}
        refreshControl={<RefreshControl refreshing={history.isRefetching} onRefresh={() => void history.refetch()} />}
      >
        <PageHeader
          title="Khóa học"
          description="Chọn mục tiêu phù hợp với bạn. Mỗi tuần học ba bài theo thứ tự và làm quiz để lưu tiến độ."
        />
        {history.isError ? (
          <Banner tone="error" text="Chưa tải được tiến độ. Bạn vẫn có thể mở từng khóa học." />
        ) : null}

        {["toeic", "ielts"].map((track) => (
          <View key={track} style={{ gap: space(3) }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5), marginTop: space(2) }}>
              <Ionicons name="school" size={24} color={colors.text} />
              <Text style={ui.h2}>Lộ trình {track.toUpperCase()}</Text>
            </View>
            {courses
              .filter((c) => c.track === track)
              .map((course, i) => {
                const { completed, current } = progress(course, history.data ?? []);
                const count = course.lessons.length;
                return (
                  <Plop key={course.slug} index={i}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={course.name}
                      onPress={() => router.push(`/courses/${course.slug}`)}
                      style={({ pressed }) => [
                        s.card,
                        pressed ? shadow.sm : shadow.md,
                        pressed && { transform: [{ translateY: 1 }] },
                      ]}
                    >
                      <View style={[s.cap, { backgroundColor: STAGE_COLORS[i % 3] }]}>
                        <Text style={s.stage}>
                          Chặng 0{i + 1} · {count / perWeek} tuần
                        </Text>
                        <Text style={ui.h2}>{course.name}</Text>
                      </View>
                      <View style={{ padding: space(4), gap: space(3) }}>
                        <Text style={[ui.body, { color: colors.textMuted }]}>{COURSE_GOALS[course.slug]}</Text>
                        {history.data ? (
                          <View style={{ gap: space(2) }}>
                            <ProgressBar value={count ? completed / count : 0} />
                            <Text style={[ui.muted, { fontFamily: fonts.bodyBold }]}>
                              {completed}/{count} bài đạt{current ? ` · Tiếp theo bài ${current.number}` : ""}
                            </Text>
                          </View>
                        ) : (
                          <Text style={ui.muted}>{count} bài học</Text>
                        )}
                        <View style={s.foot}>
                          <Text style={{ fontFamily: fonts.display, fontSize: 17, color: colors.primary }}>
                            Xem lộ trình
                          </Text>
                          <Ionicons name="arrow-forward" size={20} color={colors.primary} />
                        </View>
                      </View>
                    </Pressable>
                  </Plop>
                );
              })}
          </View>
        ))}
      </ScrollView>
    </Page>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden" },
  cap: { padding: space(4), gap: space(1) },
  stage: { fontFamily: fonts.bodyHeavy, fontSize: 13, color: colors.text },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
