import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { LessonComments } from "@/components/comments";
import { AskLeo } from "@/components/coach";
import { AudioPlayer, CourseNav, FavoriteButton, LessonBody, LevelPips, VipGate } from "@/components/feature";
import { Float, Plop, RiseIn } from "@/components/motion";
import { Button, Card, ErrorView, Loading, Page, VipBadge, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useLesson, useLessonMedia, useProfile } from "@/lib/queries";
import { colors, fonts, formatDate, levelInfo, radius, shadow, space } from "@/lib/theme";

export default function LessonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = useLesson(id);
  const media = useLessonMedia(id);
  const profile = useProfile();

  if (lesson.isLoading) return <Loading text="Đang tải nội dung bài học..." />;
  if (lesson.isError || !lesson.data)
    return (
      <Page>
        <ErrorView
          title="Không tìm thấy bài học"
          message={lesson.isError ? errorMessage(lesson.error) : "Bài học không tồn tại hoặc chưa được xuất bản."}
          onRetry={() => lesson.refetch()}
        />
      </Page>
    );

  const l = lesson.data;
  const info = levelInfo(l.level);
  // Staff read VIP lessons too: they write them and moderate the comments.
  const p = profile.data;
  const canReadVip = Boolean(p?.is_vip) || p?.role === "ADMIN" || p?.role === "EDITOR";
  const locked = l.access === "vip" && !canReadVip;
  const audio = (media.data ?? []).find((m) => m.kind === "audio");
  const images = (media.data ?? []).filter((m) => m.kind === "image");

  return (
    <Page>
      <Stack.Screen options={{ title: "Bài học" }} />
      <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
        <CourseNav id={l.id} />

        {/* Title piece: the lesson's level colour as a big paper slab. */}
        <Plop style={[s.slab, { backgroundColor: info.clay }, shadow.fill]}>
          <View style={[s.disc, { right: -40, top: -40, width: 150, height: 150 }]} />
          <View style={[s.disc, { right: 80, bottom: -50, width: 100, height: 100, opacity: 0.75 }]} />
          <View style={s.slabTop}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
              <View style={s.pill}>
                <LevelPips level={l.level} />
              </View>
              {l.access === "vip" ? <VipBadge /> : null}
            </View>
            <FavoriteButton lessonId={l.id} onClay />
          </View>
          <Text style={ui.h1}>{l.title}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
            <Ionicons name="calendar" size={16} color="rgba(38,32,54,0.75)" />
            <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: "rgba(38,32,54,0.75)" }}>
              Đăng ngày {formatDate(l.created_at)}
            </Text>
          </View>
        </Plop>

        {locked ? (
          <VipGate />
        ) : (
          <>
            {audio ? (
              <View style={{ gap: space(2.5) }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
                  <View style={[s.iconTile, { backgroundColor: colors.sky }, shadow.fill]}>
                    <Ionicons name="headset" size={20} color="#fff" />
                  </View>
                  <Text style={ui.h3}>Luyện nghe</Text>
                </View>
                <AudioPlayer src={audio.cdn_url} />
              </View>
            ) : null}
            {images.map((img) => (
              <View key={img.id} style={[s.imageWrap, shadow.sm]}>
                <Image
                  source={{ uri: img.cdn_url }}
                  contentFit="cover"
                  accessibilityLabel={`Hình minh hoạ cho bài ${l.title}`}
                  style={{ width: "100%", aspectRatio: 4 / 3 }}
                />
              </View>
            ))}
            <RiseIn>
              <Card style={{ padding: space(5) }}>
                <LessonBody body={l.body} />
              </Card>
            </RiseIn>

            {/* Quiz call to action: the next step, as the loudest piece. */}
            <View style={[s.quiz, shadow.primary]}>
              <Float
                rotate={14}
                style={[s.float, { right: -18, top: -24, width: 96, height: 96, borderRadius: radius.lg }]}
              />
              <Float
                delay={2000}
                style={[
                  s.float,
                  {
                    right: 90,
                    bottom: -28,
                    width: 70,
                    height: 70,
                    borderRadius: 35,
                    backgroundColor: colors.bubblegum,
                  },
                ]}
              />
              <View style={[s.puzzle, shadow.sm]}>
                <Ionicons name="extension-puzzle" size={30} color={colors.primary} />
              </View>
              <Text style={[ui.h2, { color: colors.primaryForeground }]}>Học xong rồi? Làm quiz thôi!</Text>
              <Text style={[ui.body, { color: "rgba(255,255,255,0.85)" }]}>
                Trắc nghiệm ngắn để củng cố kiến thức. Điểm của bạn được lưu vào mục Tiến độ.
              </Text>
              <Button
                title="Bắt đầu quiz"
                iconRight="arrow-forward"
                variant="outline"
                size="lg"
                onPress={() => router.push(`/quiz/${l.id}`)}
                style={{ alignSelf: "flex-start", borderColor: "transparent" }}
              />
            </View>

            <AskLeo lessonId={l.id} isVip={Boolean(p?.is_vip)} />
            <LessonComments lessonId={l.id} viewer={p} />
          </>
        )}
      </ScrollView>
    </Page>
  );
}

const s = StyleSheet.create({
  slab: { borderRadius: radius.xl, padding: space(5), gap: space(4), overflow: "hidden" },
  disc: { position: "absolute", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.2)" },
  slabTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pill: {
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.7)",
    paddingHorizontal: space(3.5),
    paddingVertical: space(2),
  },
  iconTile: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  imageWrap: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface2 },
  quiz: {
    borderRadius: radius.xl,
    padding: space(5),
    gap: space(3),
    backgroundColor: colors.primary,
    overflow: "hidden",
  },
  float: { position: "absolute", backgroundColor: colors.secondary },
  puzzle: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-6deg" }],
  },
});
