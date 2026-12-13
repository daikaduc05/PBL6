import Ionicons from "@expo/vector-icons/Ionicons";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { router } from "expo-router";
import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Badge, Button, Card, VipBadge, styles as ui } from "@/components/ui";
import { useFavoriteStatus, useToggleFavorite } from "@/lib/queries";
import { LEVEL_LABEL, colors, formatDate, radius, space } from "@/lib/theme";
import type { Lesson } from "@/types/api";

export function LevelBadge({ level }: { level: string }) {
  const l = LEVEL_LABEL[level] ?? { label: level, color: colors.textMuted, bg: colors.surface2 };
  return <Badge label={l.label} color={l.color} bg={l.bg} />;
}

export function LessonCard({ lesson, subtitle }: { lesson: Lesson; subtitle?: string }) {
  return (
    <Pressable onPress={() => router.push(`/lessons/${lesson.id}`)}>
      {({ pressed }) => (
        <Card style={pressed ? { opacity: 0.85 } : undefined}>
          <View style={{ flexDirection: "row", gap: space(2), alignItems: "center" }}>
            <LevelBadge level={lesson.level} />
            {lesson.access === "vip" ? <VipBadge /> : null}
          </View>
          <Text style={ui.h3} numberOfLines={2}>
            {lesson.title}
          </Text>
          <Text style={ui.muted}>{subtitle ?? formatDate(lesson.created_at)}</Text>
        </Card>
      )}
    </Pressable>
  );
}

export function FavoriteButton({ lessonId }: { lessonId: string }) {
  const { data } = useFavoriteStatus(lessonId);
  const toggle = useToggleFavorite(lessonId);
  const fav = Boolean(data?.is_favorite);
  return (
    <Pressable
      accessibilityLabel={fav ? "Bỏ yêu thích" : "Yêu thích"}
      hitSlop={10}
      onPress={() => toggle.mutate(fav)}
      disabled={toggle.isPending}
    >
      <Ionicons name={fav ? "heart" : "heart-outline"} size={26} color={fav ? colors.danger : colors.textMuted} />
    </Pressable>
  );
}

function mmss(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function AudioPlayer({ src }: { src: string }) {
  const player = useAudioPlayer(src, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);
  const duration = status.duration || 0;
  const progress = duration > 0 ? Math.min(1, status.currentTime / duration) : 0;
  const [barWidth, setBarWidth] = React.useState(1);

  const toggle = () => {
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish || (duration > 0 && status.currentTime >= duration - 0.5)) player.seekTo(0);
      player.play();
    }
  };

  return (
    <Card style={{ gap: space(3) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <Pressable onPress={toggle} style={s.playBtn} accessibilityLabel={status.playing ? "Tạm dừng" : "Phát"}>
          <Ionicons name={status.playing ? "pause" : "play"} size={24} color="#fff" />
        </Pressable>
        <View style={{ flex: 1, gap: space(1.5) }}>
          <Pressable
            onLayout={(e) => setBarWidth(e.nativeEvent.layout.width || 1)}
            onPress={(e) => duration > 0 && player.seekTo((e.nativeEvent.locationX / barWidth) * duration)}
            style={s.track}
          >
            <View style={[s.fill, { width: `${progress * 100}%` }]} />
          </Pressable>
          <Text style={ui.muted}>
            {mmss(status.currentTime)} / {mmss(duration)}
            {status.isBuffering ? "  · đang tải" : ""}
          </Text>
        </View>
        <Pressable onPress={() => player.seekTo(Math.max(0, status.currentTime - 5))} hitSlop={8}>
          <Ionicons name="play-back" size={22} color={colors.textMuted} />
        </Pressable>
      </View>
    </Card>
  );
}

export function VipGate() {
  const perks = [
    "Mở khoá toàn bộ bài học nâng cao",
    "Làm trọn bộ bài kiểm tra của bài VIP",
    "Luyện nghe audio không giới hạn",
  ];
  return (
    <Card style={{ alignItems: "center", gap: space(3), borderColor: colors.secondary, borderWidth: 2 }}>
      <View style={s.crown}>
        <Ionicons name="lock-closed" size={28} color="#92400e" />
      </View>
      <Text style={[ui.h2, { textAlign: "center" }]}>Nội dung dành riêng cho thành viên VIP</Text>
      <View style={{ gap: space(1.5), alignSelf: "stretch" }}>
        {perks.map((p) => (
          <View key={p} style={{ flexDirection: "row", gap: space(2) }}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={[ui.body, { flex: 1 }]}>{p}</Text>
          </View>
        ))}
      </View>
      <Button title="Nâng cấp VIP" variant="vip" onPress={() => router.push("/checkout")} style={{ alignSelf: "stretch" }} />
    </Card>
  );
}

/** Same light markup the web lesson page renders: ##/### headings, "- " lists. */
export function LessonBody({ body }: { body: string | null }) {
  if (!body) {
    return <Text style={ui.muted}>Nội dung chi tiết bài học đang được biên soạn.</Text>;
  }
  return (
    <View style={{ gap: space(3) }}>
      {body.split("\n\n").map((para, i) => {
        const t = para.trim();
        if (!t) return null;
        if (t.startsWith("###")) return <Text key={i} style={ui.h3}>{t.replace(/^###\s*/, "")}</Text>;
        if (t.startsWith("##")) return <Text key={i} style={ui.h2}>{t.replace(/^##\s*/, "")}</Text>;
        if (t.startsWith("- ") || t.startsWith("* ")) {
          return (
            <View key={i} style={{ gap: space(1) }}>
              {t.split("\n").map((it, j) => (
                <Text key={j} style={ui.body}>
                  {"•  "}
                  {it.replace(/^[-*]\s*/, "")}
                </Text>
              ))}
            </View>
          );
        }
        return <Text key={i} style={ui.body}>{t}</Text>;
      })}
    </View>
  );
}

const s = StyleSheet.create({
  playBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  track: { height: 8, borderRadius: radius.full, backgroundColor: colors.surface2, overflow: "hidden" },
  fill: { height: 8, backgroundColor: colors.primary },
  crown: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.secondarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
});
