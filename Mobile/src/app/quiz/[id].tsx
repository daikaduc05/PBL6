import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as React from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Banner, Button, Card, Empty, ErrorView, Loading, styles as ui } from "@/components/ui";
import { ApiError, errorMessage } from "@/lib/api";
import { useLessonQuiz, useSubmitQuiz } from "@/lib/queries";
import { colors, radius, space } from "@/lib/theme";
import type { QuizResult } from "@/types/api";

/** `id` is the lesson id, as on the web (/quiz/[lessonId]). */
export default function QuizScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const quiz = useLessonQuiz(id);
  const submit = useSubmitQuiz();
  const [answers, setAnswers] = React.useState<Record<string, string[]>>({});
  const [result, setResult] = React.useState<QuizResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [startedAt, setStartedAt] = React.useState(() => Date.now());

  if (quiz.isLoading) return <Loading text="Đang tải bài kiểm tra..." />;
  if (quiz.isError || !quiz.data) {
    if (quiz.error instanceof ApiError && quiz.error.status === 404)
      return <Empty title="Bài học này chưa có bài kiểm tra" hint="Hãy quay lại sau nhé." />;
    return <ErrorView message={errorMessage(quiz.error)} onRetry={() => quiz.refetch()} />;
  }
  const q = quiz.data;
  const answered = q.questions.filter((qq) => (answers[qq.id] ?? []).length > 0).length;

  function choose(questionId: string, optionId: string, multi: boolean) {
    if (result) return;
    setAnswers((a) => {
      const cur = a[questionId] ?? [];
      if (!multi) return { ...a, [questionId]: [optionId] };
      return { ...a, [questionId]: cur.includes(optionId) ? cur.filter((x) => x !== optionId) : [...cur, optionId] };
    });
  }

  async function doSubmit() {
    setError(null);
    try {
      const r = await submit.mutateAsync({
        quizId: q.id,
        answers: q.questions.map((qq) => ({ question_id: qq.id, selected_option_ids: answers[qq.id] ?? [] })),
        duration_seconds: Math.round((Date.now() - startedAt) / 1000),
      });
      setResult(r);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function confirmSubmit() {
    const missing = q.questions.length - answered;
    if (missing === 0) return void doSubmit();
    Alert.alert("Nộp bài?", `Bạn còn ${missing} câu chưa trả lời.`, [
      { text: "Làm tiếp", style: "cancel" },
      { text: "Nộp bài", onPress: () => void doSubmit() },
    ]);
  }

  function retry() {
    setAnswers({});
    setResult(null);
    setStartedAt(Date.now());
  }

  const byQuestion = new Map(result?.results.map((r) => [r.question_id, r]) ?? []);

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      <Stack.Screen options={{ title: q.title }} />
      {result ? (
        <Card style={{ alignItems: "center", gap: space(2), borderColor: result.passed ? colors.success : colors.warning }}>
          <Text style={ui.muted}>Điểm của bạn</Text>
          <Text style={{ fontSize: 40, fontWeight: "800", color: result.passed ? colors.success : colors.warning }}>
            {result.score}
            <Text style={{ fontSize: 18, color: colors.textMuted }}> / 100</Text>
          </Text>
          <Text style={ui.body}>
            Đúng {result.correct_answers_count}/{result.total_questions} câu · Điểm cao nhất: {result.highest_score}
          </Text>
          <Text style={[ui.h3, { color: result.passed ? colors.success : colors.warning }]}>
            {result.passed ? "Đạt! Làm tốt lắm." : "Chưa đạt, hãy ôn lại và thử lần nữa."}
          </Text>
          <View style={{ flexDirection: "row", gap: space(2), alignSelf: "stretch" }}>
            <Button title="Làm lại" variant="outline" onPress={retry} style={{ flex: 1 }} />
            <Button title="Về bài học" onPress={() => router.back()} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : (
        <Text style={ui.muted}>
          Đã trả lời {answered}/{q.questions.length} câu
        </Text>
      )}

      {q.questions.map((qq, idx) => {
        const multi = qq.type === "MULTI_CHOICE";
        const selected = answers[qq.id] ?? [];
        const res = byQuestion.get(qq.id);
        return (
          <Card key={qq.id} style={{ gap: space(3) }}>
            <Text style={ui.h3}>
              Câu {idx + 1}. {qq.content}
            </Text>
            {multi ? <Text style={ui.muted}>Chọn tất cả đáp án đúng</Text> : null}
            {qq.options.map((o) => {
              const isSel = selected.includes(o.id);
              const isCorrect = res?.correct_option_ids.includes(o.id);
              let border = isSel ? colors.primary : colors.border;
              let bg = isSel ? colors.primarySoft : colors.background;
              if (res) {
                if (isCorrect) {
                  border = colors.success;
                  bg = colors.successSoft;
                } else if (isSel) {
                  border = colors.danger;
                  bg = colors.dangerSoft;
                }
              }
              return (
                <Pressable
                  key={o.id}
                  onPress={() => choose(qq.id, o.id, multi)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: space(3),
                    borderWidth: 1.5,
                    borderColor: border,
                    backgroundColor: bg,
                    borderRadius: radius.md,
                    padding: space(3),
                  }}
                >
                  <Ionicons
                    name={multi ? (isSel ? "checkbox" : "square-outline") : isSel ? "radio-button-on" : "radio-button-off"}
                    size={20}
                    color={isSel ? colors.primary : colors.textMuted}
                  />
                  <Text style={[ui.body, { flex: 1 }]}>{o.content}</Text>
                  {res && isCorrect ? <Ionicons name="checkmark-circle" size={20} color={colors.success} /> : null}
                  {res && isSel && !isCorrect ? <Ionicons name="close-circle" size={20} color={colors.danger} /> : null}
                </Pressable>
              );
            })}
          </Card>
        );
      })}

      {error ? <Banner tone="error" text={error} /> : null}
      {!result ? <Button title="Nộp bài" onPress={confirmSubmit} loading={submit.isPending} /> : null}
    </ScrollView>
  );
}
