// Leo on the app's screens, as the web's StudyCoach launcher: he stands in the
// corner, now and then dances and says something (a lesson picked for the
// learner among it), and opens the chat when tapped.
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { Lion } from "@/components/lion";
import { pop } from "@/components/motion";
import { styles as ui } from "@/components/ui";
import { useProfile, useRecommendations } from "@/lib/queries";
import { colors, fonts, radius, shadow, space } from "@/lib/theme";

const FIRST_LINE_MS = 1_500;
const SPEAKING_MS = 9_000;
const QUIET_MS = 30_000;

/** Closing his speech bubble keeps him quiet until the app restarts. */
let muted = false;

export function CoachLauncher({ bottom }: { bottom: number }) {
  const profile = useProfile();
  const { data: recommendations = [] } = useRecommendations();
  // Counts up: odd while speaking, even while quiet.
  const [turn, setTurn] = React.useState(0);
  const [quiet, setQuiet] = React.useState(muted);
  const speaking = !quiet && turn % 2 === 1;

  React.useEffect(() => {
    if (quiet) return;
    const wait = turn === 0 ? FIRST_LINE_MS : speaking ? SPEAKING_MS : QUIET_MS;
    const timer = setTimeout(() => setTurn((t) => t + 1), wait);
    return () => clearTimeout(timer);
  }, [turn, quiet, speaking]);

  const isVip = Boolean(profile.data?.is_vip);
  const next = recommendations[0];
  // Vietnamese given names come last.
  const givenName = profile.data?.full_name.trim().split(/\s+/).at(-1);
  const lines: { text: string; lessonId?: string }[] = [
    { text: `Gràooo! Chào ${givenName || "bạn"}, mình là Leo. Hôm nay học gì nào?` },
    ...(next ? [{ text: `Mình chọn cho bạn bài “${next.title}”. Vào học luôn nhé!`, lessonId: next.lesson_id }] : []),
    {
      text: isVip ? "Có chỗ nào chưa hiểu? Bấm vào mình rồi hỏi nhé!" : "Mỗi ngày một bài ngắn thôi là tiến bộ rồi đó!",
    },
    { text: "Let’s dance! Nhảy một chút cho tỉnh rồi học tiếp nào!" },
  ];
  const line = lines[Math.floor(turn / 2) % lines.length]!;

  function mute() {
    muted = true;
    setQuiet(true);
  }

  return (
    <View pointerEvents="box-none" style={[s.corner, { bottom: bottom + space(2) }]}>
      {speaking ? (
        <Animated.View entering={pop()} style={[s.bubble, shadow.md]}>
          {line.lessonId ? (
            <Text
              accessibilityRole="link"
              onPress={() => router.push(`/lessons/${line.lessonId}`)}
              style={[s.bubbleText, { color: colors.primary, textDecorationLine: "underline" }]}
            >
              {line.text}
            </Text>
          ) : (
            <Text style={s.bubbleText}>{line.text}</Text>
          )}
          <Pressable
            onPress={mute}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Cho Leo im lặng"
            style={s.mute}
          >
            <Ionicons name="close" size={18} color={colors.textMuted} />
          </Pressable>
          <View style={s.tail} />
        </Animated.View>
      ) : null}
      <Pressable
        onPress={() => router.push("/coach")}
        accessibilityRole="button"
        accessibilityLabel="Hỏi Leo, trợ lý học tập"
        style={({ pressed }) => [{ alignItems: "center" }, pressed && { transform: [{ scale: 0.96 }] }]}
      >
        <Lion size={96} mood={speaking ? "dance" : "idle"} talking={speaking} />
      </Pressable>
    </View>
  );
}

/** On a lesson: ask Leo about the lesson that is open. */
export function AskLeo({ lessonId, isVip }: { lessonId: string; isVip: boolean }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/coach", params: { lesson: lessonId } })}
      accessibilityRole="button"
      style={({ pressed }) => [s.ask, shadow.sm, pressed && { transform: [{ translateY: 1 }] }]}
    >
      <Lion headOnly size={64} style={s.askHead} />
      <View style={{ flex: 1, gap: space(0.5) }}>
        <Text style={ui.h3}>Hỏi Leo về bài này</Text>
        <Text style={[ui.body, { color: colors.textMuted }]}>
          {isVip ? "Chỗ nào chưa hiểu, Leo giải thích ngay." : "Trợ lý học tập AI dành cho tài khoản VIP."}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={22} color={colors.primary} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  corner: { position: "absolute", right: space(2), flexDirection: "row", alignItems: "flex-end", gap: space(1) },
  bubble: {
    width: 220,
    marginBottom: 56,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    paddingVertical: space(3),
    paddingLeft: space(4),
    paddingRight: space(9),
  },
  bubbleText: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 20, color: colors.text },
  mute: {
    position: "absolute",
    right: 0,
    top: 0,
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  tail: {
    position: "absolute",
    right: 18,
    bottom: -9,
    width: 16,
    height: 16,
    transform: [{ rotate: "45deg" }],
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  ask: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    padding: space(4),
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primarySoft,
  },
  askHead: { borderRadius: 32, backgroundColor: colors.primarySoft },
});
