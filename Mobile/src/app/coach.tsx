// Leo, the study coach (VIP): Frontend/src/components/coach/study-coach.tsx's
// panel as a screen of its own. Opened from Leo in the corner, or from a
// lesson with ?lesson=<id> so he can see the lesson that is open.
import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as React from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LessonBody } from "@/components/feature";
import { Lion } from "@/components/lion";
import { Button, Loading, Page, styles as ui } from "@/components/ui";
import { useCoachChat } from "@/lib/coach";
import { useAssistantStatus, useLesson, useProfile } from "@/lib/queries";
import { colors, fonts, radius, shadow, space } from "@/lib/theme";
import type { ChatMessage } from "@/types/api";

const MAX_QUESTION = 2000;

export default function CoachScreen() {
  const profile = useProfile();
  const { lesson } = useLocalSearchParams<{ lesson?: string }>();

  if (profile.isLoading || !profile.data) return <Loading text="Đang gọi Leo..." />;
  if (!profile.data.is_vip) return <VipOnly />;
  return <Conversation userId={profile.data.id} lessonId={lesson ?? null} />;
}

function VipOnly() {
  return (
    <Page>
      <Stack.Screen options={{ title: "Leo, trợ lý học tập" }} />
      <ScrollView contentContainerStyle={[ui.content, { alignItems: "center", gap: space(5), paddingTop: space(8) }]}>
        <Lion size={200} mood="dance" talking />
        <Text style={[ui.body, { textAlign: "center", fontSize: 17, lineHeight: 26 }]}>
          Mình là Leo! Mình xem điểm và bài bạn đã học để gợi ý hướng học tiếp và giải đáp thắc mắc. Trò chuyện với
          mình là tính năng của tài khoản VIP.
        </Text>
        <Button title="Nâng cấp VIP" icon="trophy" variant="vip" size="lg" onPress={() => router.replace("/checkout")} />
      </ScrollView>
    </Page>
  );
}

/** True while an answer is arriving and for a moment after, because answers
 * arrive much faster than anyone could say them. */
function useTalking(last: ChatMessage | undefined, pending: boolean): boolean {
  const [talking, setTalking] = React.useState(false);
  const arriving = pending && last?.role === "assistant";
  const length = last?.content.length ?? 0;
  // Adjusting state while rendering, React's pattern for "react to a prop change".
  const [wasArriving, setWasArriving] = React.useState(arriving);
  if (arriving !== wasArriving) {
    setWasArriving(arriving);
    if (arriving) setTalking(true);
  }
  React.useEffect(() => {
    if (!talking || arriving) return;
    const timer = setTimeout(() => setTalking(false), Math.min(7_000, 1_500 + length * 15));
    return () => clearTimeout(timer);
  }, [talking, arriving, length]);
  return talking && !(pending && last?.role === "user");
}

function Conversation({ userId, lessonId }: { userId: string; lessonId: string | null }) {
  const status = useAssistantStatus(true);
  const { messages, pending, error, send, stop, clear } = useCoachChat(userId);
  const lesson = useLesson(lessonId ?? "");
  const [draft, setDraft] = React.useState("");
  const insets = useSafeAreaInsets();
  const scrollRef = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const thinking = pending && messages.at(-1)?.role === "user";
  const talking = useTalking(messages.at(-1), pending);

  const off = status.data?.enabled === false;
  const usedUp = status.data?.remaining === 0;
  const blocked = off || usedUp;

  async function ask(text: string) {
    const question = text.trim();
    if (!question || pending || blocked) return;
    setDraft("");
    if (!(await send(question, lessonId))) setDraft((d) => d || question);
  }

  const starters = [
    lessonId ? "Giải thích ngắn gọn bài này giúp mình" : "Mình nên học gì tiếp theo?",
    "Mình đang yếu ở chủ đề nào?",
    "Lập kế hoạch học 7 ngày cho mình",
  ];

  return (
    <Page>
      <Stack.Screen
        options={{
          title: "Leo, trợ lý học tập",
          headerRight: () =>
            messages.length > 0 ? (
              <Pressable
                onPress={clear}
                disabled={pending}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Xoá cuộc trò chuyện"
                style={{ marginRight: space(2), opacity: pending ? 0.5 : 1 }}
              >
                <Ionicons name="trash-outline" size={22} color={colors.primaryForeground} />
              </Pressable>
            ) : null,
        }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: space(4), gap: space(4) }}
          keyboardShouldPersistTaps="handled"
          // An empty chat starts at the top, where Leo is dancing.
          onContentSizeChange={() => {
            if (messages.length > 0 || error) scrollRef.current?.scrollToEnd({ animated: true });
          }}
        >
          {messages.length === 0 ? (
            <View style={{ gap: space(4) }}>
              <Lion size={150} mood="dance" talking style={{ alignSelf: "center" }} />
              <Text style={[ui.body, { fontSize: 16, lineHeight: 24 }]}>
                Chào bạn, mình là Leo! Mình xem được điểm và bài bạn đã học, nên cứ hỏi về việc học của bạn nhé.
              </Text>
              {lessonId && lesson.data ? (
                <View style={s.context}>
                  <Ionicons name="book" size={16} color={colors.primary} />
                  <Text style={s.contextText} numberOfLines={2}>
                    Đang xem: {lesson.data.title}
                  </Text>
                </View>
              ) : null}
              {!blocked
                ? starters.map((q) => (
                    <Pressable
                      key={q}
                      onPress={() => void ask(q)}
                      accessibilityRole="button"
                      style={({ pressed }) => [s.starter, pressed && { borderColor: colors.primary }]}
                    >
                      <Text style={s.starterText}>{q}</Text>
                    </Pressable>
                  ))
                : null}
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
              <Lion
                headOnly
                size={56}
                mood={thinking ? "think" : talking ? "dance" : "idle"}
                talking={talking}
                style={{ borderRadius: 28, backgroundColor: colors.primarySoft }}
              />
              <Text style={[ui.body, { flex: 1, color: colors.textMuted }]}>
                {lessonId && lesson.data ? `Đang hỏi về bài “${lesson.data.title}”` : "Hỏi Leo về việc học của bạn"}
              </Text>
            </View>
          )}

          {messages.map((m, i) =>
            m.role === "user" ? (
              <View key={i} style={[s.bubble, s.mine]} accessibilityLabel={`Bạn: ${m.content}`}>
                <Text style={s.mineText} selectable>
                  {m.content}
                </Text>
              </View>
            ) : (
              <View key={i} style={[s.bubble, s.leo]} accessibilityLabel="Leo trả lời">
                <LessonBody body={m.content} style={{ gap: space(3) }} />
              </View>
            ),
          )}

          {thinking ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }} accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[ui.body, { color: colors.textMuted }]}>Leo đang suy nghĩ…</Text>
            </View>
          ) : null}
          {error ? (
            <Text style={[ui.errorText, { fontSize: 15 }]} accessibilityLiveRegion="assertive">
              {error}
            </Text>
          ) : null}
        </ScrollView>

        <View style={[s.composer, { paddingBottom: space(3) + insets.bottom }]}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space(2) }}>
            <TextInput
              accessibilityLabel="Câu hỏi cho Leo"
              placeholder={lessonId ? "Hỏi về bài đang mở…" : "Hỏi về việc học của bạn…"}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.primary}
              multiline
              maxLength={MAX_QUESTION}
              editable={!blocked}
              value={draft}
              onChangeText={setDraft}
              style={[ui.input, s.input, blocked && { opacity: 0.5 }]}
            />
            {pending ? (
              <Pressable onPress={stop} accessibilityRole="button" accessibilityLabel="Dừng" style={[s.send, s.stop]}>
                <Ionicons name="stop" size={20} color={colors.text} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void ask(draft)}
                disabled={blocked || !draft.trim()}
                accessibilityRole="button"
                accessibilityLabel="Gửi"
                style={[s.send, shadow.fill, (blocked || !draft.trim()) && { opacity: 0.5 }]}
              >
                <Ionicons name="send" size={20} color={colors.primaryForeground} />
              </Pressable>
            )}
          </View>
          <Text style={s.caption}>
            {off
              ? "Leo đang tạm nghỉ."
              : usedUp
                ? "Bạn đã dùng hết tin nhắn hôm nay. Mai quay lại nhé."
                : `${status.data ? `Còn ${status.data.remaining}/${status.data.daily_limit} tin hôm nay. ` : ""}Câu hỏi, tên và tiến độ học của bạn được gửi tới OpenAI. AI có thể trả lời sai.`}
          </Text>
        </View>
      </KeyboardAvoidingView>
    </Page>
  );
}

const s = StyleSheet.create({
  bubble: { maxWidth: "92%", borderRadius: radius.lg, paddingHorizontal: space(4), paddingVertical: space(3) },
  mine: { alignSelf: "flex-end", backgroundColor: colors.primary },
  mineText: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 22, color: colors.primaryForeground },
  leo: { alignSelf: "flex-start", backgroundColor: colors.surface2 },
  starter: {
    minHeight: 48,
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(4),
    paddingVertical: space(2.5),
  },
  starterText: { fontFamily: fonts.bodyHeavy, fontSize: 15, color: colors.text },
  context: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    padding: space(3),
  },
  contextText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 14, color: colors.primaryDeep },
  composer: {
    gap: space(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(3),
    paddingTop: space(3),
  },
  input: { flex: 1, minHeight: 48, maxHeight: 140, paddingTop: space(3), textAlignVertical: "top" },
  send: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  stop: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border },
  caption: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.textMuted },
});
