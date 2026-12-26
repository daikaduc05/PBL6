import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button, Card, Empty, Page, PageHeader, ProgressBar, styles as ui } from "@/components/ui";
import { courses, nextCourse, passScore, perWeek, progress } from "@/lib/courses";
import { useHistory } from "@/lib/queries";
import { colors, fonts, space } from "@/lib/theme";

export default function RoadmapScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const history = useHistory();
  const course = courses.find((c) => c.slug === slug);

  if (!course) {
    return (
      <Page>
        <Empty title="Không tìm thấy khóa học" icon="school" />
      </Page>
    );
  }

  const { units, current, completed } = progress(course, history.data ?? []);
  const next = nextCourse(course);
  const weeks = Math.ceil(units.length / perWeek);
  const ratio = units.length ? completed / units.length : 0;

  return (
    <Page>
      <Stack.Screen options={{ title: course.name }} />
      <ScrollView
        style={ui.screen}
        contentContainerStyle={ui.content}
        refreshControl={<RefreshControl refreshing={history.isRefetching} onRefresh={() => void history.refetch()} />}
      >
        <PageHeader
          title={course.name}
          description={`${weeks} tuần · ${units.length} bài. Đạt từ ${passScore}% quiz để hoàn thành một bài. Bạn có thể học lại bất cứ lúc nào.`}
        />

        {history.data ? (
          <Card style={{ gap: space(3) }}>
            <View style={s.row}>
              <Text style={[ui.body, { fontFamily: fonts.bodyHeavy }]}>
                {current ? `Đã đạt ${completed}/${units.length} bài` : "Đã hoàn thành khóa học!"}
              </Text>
              <Text style={[ui.body, { fontFamily: fonts.bodyHeavy }]}>{Math.round(ratio * 100)}%</Text>
            </View>
            <ProgressBar value={ratio} />
            {current ? (
              <Button
                title={`${current.score !== undefined ? "Ôn lại" : completed ? "Học tiếp" : "Bắt đầu"} bài ${current.number}`}
                iconRight="arrow-forward"
                onPress={() => router.push(`/lessons/${current.id}`)}
              />
            ) : next ? (
              <Button
                title={`Sang ${next.name}`}
                iconRight="arrow-forward"
                onPress={() => router.replace(`/courses/${next.slug}`)}
              />
            ) : null}
          </Card>
        ) : history.isError ? (
          <Button title="Tải lại tiến độ" variant="outline" icon="refresh" onPress={() => history.refetch()} />
        ) : (
          <Text style={ui.muted}>Đang tải tiến độ…</Text>
        )}

        {Array.from({ length: weeks }, (_, week) => {
          const group = units.slice(week * perWeek, (week + 1) * perWeek);
          return (
            <View key={week} style={{ gap: space(2) }}>
              <View style={s.row}>
                <Text style={ui.h3}>Tuần {week + 1}</Text>
                {history.data ? (
                  <Text style={ui.muted}>
                    {group.filter((u) => u.done).length}/{group.length} bài đạt
                  </Text>
                ) : null}
              </View>
              <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
                {group.map((unit, i) => {
                  const isCurrent = Boolean(history.data) && current === unit;
                  return (
                    <Pressable
                      key={unit.id}
                      onPress={() => router.push(`/lessons/${unit.id}`)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isCurrent }}
                      style={({ pressed }) => [
                        s.unit,
                        i > 0 && s.divider,
                        isCurrent && { backgroundColor: "rgba(98,71,224,0.1)" },
                        pressed && { backgroundColor: "rgba(98,71,224,0.06)" },
                      ]}
                    >
                      <View style={[s.num, { backgroundColor: unit.done ? colors.mint : colors.surface2 }]}>
                        {unit.done ? (
                          <Ionicons name="checkmark" size={20} color={colors.text} accessibilityLabel="Đã đạt" />
                        ) : (
                          <Text style={{ fontFamily: fonts.bodyHeavy, color: colors.text }}>
                            {String(unit.number).padStart(2, "0")}
                          </Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[ui.body, { fontFamily: fonts.bodyBold }]}>{unit.title}</Text>
                        {unit.score !== undefined ? (
                          <Text style={ui.muted}>
                            Bài {unit.number} · {unit.done ? "Đã đạt" : "Cần ôn lại"} · {Math.round(unit.score)}%
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                    </Pressable>
                  );
                })}
              </Card>
            </View>
          );
        })}
      </ScrollView>
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  unit: { flexDirection: "row", alignItems: "center", gap: space(3), padding: space(4) },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  num: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
