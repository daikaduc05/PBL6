import { Image } from "expo-image";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { AudioPlayer, FavoriteButton, LessonBody, LevelBadge, VipGate } from "@/components/feature";
import { Button, Card, ErrorView, Loading, VipBadge, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useLesson, useLessonMedia, useProfile } from "@/lib/queries";
import { colors, formatDate, radius, space } from "@/lib/theme";

export default function LessonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = useLesson(id);
  const media = useLessonMedia(id);
  const profile = useProfile();

  if (lesson.isLoading) return <Loading text="Đang tải nội dung bài học..." />;
  if (lesson.isError || !lesson.data)
    return (
      <ErrorView
        message={lesson.isError ? errorMessage(lesson.error) : "Không tìm thấy bài học hoặc bài học chưa được xuất bản."}
        onRetry={() => lesson.refetch()}
      />
    );

  const l = lesson.data;
  const locked = l.access === "vip" && !profile.data?.is_vip;
  const audio = (media.data ?? []).find((m) => m.kind === "audio");
  const images = (media.data ?? []).filter((m) => m.kind === "image");

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      <Stack.Screen options={{ title: l.title }} />
      <View style={{ gap: space(3) }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
          <LevelBadge level={l.level} />
          {l.access === "vip" ? <VipBadge /> : null}
          <Text style={[ui.muted, { flex: 1 }]}>{formatDate(l.created_at)}</Text>
          <FavoriteButton lessonId={l.id} />
        </View>
        <Text style={ui.h1}>{l.title}</Text>
      </View>

      {locked ? (
        <VipGate />
      ) : (
        <>
          {audio ? (
            <View style={{ gap: space(2) }}>
              <Text style={ui.h3}>Phần luyện nghe</Text>
              <AudioPlayer src={audio.cdn_url} />
            </View>
          ) : null}
          {images.map((img) => (
            <Image
              key={img.id}
              source={{ uri: img.cdn_url }}
              contentFit="cover"
              style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: radius.lg, backgroundColor: colors.surface2 }}
            />
          ))}
          <Card>
            <LessonBody body={l.body} />
          </Card>
          <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft, gap: space(3) }}>
            <Text style={ui.h3}>Kiểm tra kiến thức bài học</Text>
            <Text style={ui.muted}>Làm bài trắc nghiệm để củng cố kiến thức và ghi nhận điểm vào lịch sử học tập.</Text>
            <Button title="Làm bài kiểm tra" onPress={() => router.push(`/quiz/${l.id}`)} />
          </Card>
        </>
      )}
    </ScrollView>
  );
}
