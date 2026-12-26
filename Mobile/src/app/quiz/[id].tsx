import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as React from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { CrumbBurst, Plop, Pop, SlideIn, useCountUp } from "@/components/motion";
import { Banner, Button, Card, Empty, ErrorView, Loading, Page, ProgressBar, styles as ui } from "@/components/ui";
import { ApiError, errorMessage } from "@/lib/api";
import { useLessonQuiz, useSubmitQuiz } from "@/lib/queries";
import { colors, fonts, radius, shadow, space } from "@/lib/theme";
import type { QuizQuestion, QuizResult } from "@/types/api";

// Same answer-letter papers as the web quiz runner.
const LETTER_COLORS = [colors.sky, colors.tangerine, colors.mint, colors.bubblegum];

/** A reading question is stored as "passage, blank line, prompt". */
function splitQuestion(content: string) {
  const at = content.lastIndexOf("\n\n");
  return at < 0 ? { passage: "", prompt: content } : { passage: content.slice(0, at), prompt: content.slice(at + 2) };
}

function mmss(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

/** `id` is the lesson id, as on the web (/quiz/[lessonId]). */
export default function QuizScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const quiz = useLessonQuiz(id);
  const submit = useSubmitQuiz();
  const [answers, setAnswers] = React.useState<Record<string, string[]>>({});
  const [current, setCurrent] = React.useState(0);
  // Which side the next question slides in from (animate-slide-next / -prev).
  const [from, setFrom] = React.useState<"right" | "left">("right");
  const [result, setResult] = React.useState<QuizResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [startedAt, setStartedAt] = React.useState(() => Date.now());
  const [now, setNow] = React.useState(() => Date.now());
  const scroll = React.useRef<ScrollViewInstance>(null);

  React.useEffect(() => {
    if (result) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [result]);

  if (quiz.isLoading) return <Loading text="Đang tải bài kiểm tra..." />;
  if (quiz.isError || !quiz.data) {
    if (quiz.error instanceof ApiError && quiz.error.status === 404)
      return (
        <Page>
          <Empty title="Bài học này chưa có bài kiểm tra" hint="Hãy quay lại sau nhé." icon="extension-puzzle" />
        </Page>
      );
    return (
      <Page>
        <ErrorView message={errorMessage(quiz.error)} onRetry={() => quiz.refetch()} />
      </Page>
    );
  }

  const q = quiz.data;
  const total = q.questions.length;
  const answered = q.questions.filter((qq) => (answers[qq.id] ?? []).length > 0).length;
  const question = q.questions[Math.min(current, total - 1)];

  function choose(qq: QuizQuestion, optionId: string) {
    const multi = qq.type === "MULTI_CHOICE";
    setAnswers((a) => {
      const cur = a[qq.id] ?? [];
      if (!multi) return { ...a, [qq.id]: [optionId] };
      return { ...a, [qq.id]: cur.includes(optionId) ? cur.filter((x) => x !== optionId) : [...cur, optionId] };
    });
  }

  function goTo(i: number) {
    setFrom(i < current ? "left" : "right");
    setCurrent(i);
    scroll.current?.scrollTo({ y: 0, animated: true });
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
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function confirmSubmit() {
    const missing = total - answered;
    if (missing === 0) return void doSubmit();
    Alert.alert("Nộp bài?", `Bạn còn ${missing} câu chưa trả lời. Nộp bài ngay bây giờ chứ?`, [
      { text: "Làm tiếp", style: "cancel" },
      { text: "Nộp bài", onPress: () => void doSubmit() },
    ]);
  }

  function retry() {
    setAnswers({});
    setResult(null);
    setCurrent(0);
    setStartedAt(Date.now());
    setNow(Date.now());
  }

  return (
    <Page>
      <Stack.Screen options={{ title: "Bài kiểm tra" }} />
      <ScrollView ref={scroll} style={ui.screen} contentContainerStyle={ui.content}>
        {result ? (
          <ResultView quizTitle={q.title} questions={q.questions} answers={answers} result={result} onRetry={retry} />
        ) : question ? (
          <>
            <View style={{ gap: space(3) }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space(3) }}>
                <View style={{ flex: 1, gap: space(1) }}>
                  <Text style={ui.h2}>{q.title}</Text>
                  <Text style={ui.muted}>
                    Đã trả lời{" "}
                    <Text style={{ fontFamily: fonts.bodyHeavy, color: colors.primary }}>
                      {answered}/{total}
                    </Text>{" "}
                    câu
                  </Text>
                </View>
                <View style={[s.timer, shadow.sm]}>
                  <Ionicons name="time" size={18} color={colors.primary} />
                  <Text style={{ fontFamily: fonts.display, fontSize: 17, color: colors.text }}>
                    {mmss(Math.max(0, Math.round((now - startedAt) / 1000)))}
                  </Text>
                </View>
              </View>
              <View style={[s.progressWrap, shadow.sm]}>
                <ProgressBar value={total ? answered / total : 0} color={colors.mint} />
              </View>
            </View>

            <SlideIn key={question.id} from={from}>
              <QuestionCard
                question={question}
                index={current}
                total={total}
                selected={answers[question.id] ?? []}
                onChoose={(optionId) => choose(question, optionId)}
              />
            </SlideIn>

            <View style={{ flexDirection: "row", gap: space(3) }}>
              <Button
                title="Câu trước"
                icon="arrow-back"
                variant="outline"
                disabled={current === 0}
                onPress={() => goTo(current - 1)}
                style={{ flex: 1 }}
              />
              {current < total - 1 ? (
                <Button
                  title="Câu tiếp"
                  iconRight="arrow-forward"
                  onPress={() => goTo(current + 1)}
                  style={{ flex: 1 }}
                />
              ) : (
                <Button
                  title="Nộp bài"
                  icon="send"
                  variant="success"
                  onPress={confirmSubmit}
                  loading={submit.isPending}
                  style={{ flex: 1 }}
                />
              )}
            </View>
            {error ? <Banner tone="error" text={error} /> : null}

            <Card style={{ gap: space(3) }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={ui.h3}>Bản đồ câu hỏi</Text>
                <Pressable onPress={confirmSubmit} hitSlop={8} accessibilityRole="button">
                  <Text style={{ fontFamily: fonts.bodyHeavy, fontSize: 15, color: colors.primary }}>Nộp bài sớm</Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2.5) }}>
                {q.questions.map((qq, i) => {
                  const done = (answers[qq.id] ?? []).length > 0;
                  const isCurrent = i === current;
                  return (
                    <Pressable
                      key={qq.id}
                      onPress={() => goTo(i)}
                      accessibilityRole="button"
                      accessibilityLabel={`Câu ${i + 1}${done ? ", đã trả lời" : ", chưa trả lời"}`}
                      style={[
                        s.mapCell,
                        { backgroundColor: done ? colors.primary : colors.surface2 },
                        done && shadow.fill,
                        isCurrent && { borderWidth: 3, borderColor: colors.secondary },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: fonts.displayHeavy,
                          fontSize: 17,
                          color: done ? "#fff" : colors.textMuted,
                        }}
                      >
                        {i + 1}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          </>
        ) : (
          <Empty title="Bài kiểm tra chưa có câu hỏi" icon="extension-puzzle" />
        )}
      </ScrollView>
    </Page>
  );
}

function QuestionCard({
  question,
  index,
  total,
  selected,
  onChoose,
}: {
  question: QuizQuestion;
  index: number;
  total: number;
  selected: string[];
  onChoose: (optionId: string) => void;
}) {
  const multi = question.type === "MULTI_CHOICE";
  const { passage, prompt } = splitQuestion(question.content);
  return (
    <Card style={{ padding: space(5), gap: space(4) }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: space(2),
        }}
      >
        <View style={[s.qPill, shadow.fill]}>
          <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 16, color: "#fff" }}>
            Câu {index + 1}
            <Text style={{ opacity: 0.75 }}>/{total}</Text>
          </Text>
        </View>
        <View style={s.hint}>
          <Text style={[ui.caption, { fontSize: 13 }]}>{multi ? "Chọn nhiều đáp án" : "Chọn 1 đáp án"}</Text>
        </View>
      </View>

      {passage ? (
        <View style={s.passage}>
          {passage.split("\n").map((line, i) => (
            <Text key={i} style={ui.body}>
              {line}
            </Text>
          ))}
        </View>
      ) : null}

      <Text
        style={{
          fontFamily: fonts.display,
          fontSize: passage ? 20 : 24,
          lineHeight: passage ? 26 : 30,
          color: colors.text,
        }}
      >
        {prompt}
      </Text>

      <View style={{ gap: space(3) }} accessibilityRole={multi ? undefined : "radiogroup"}>
        {question.options.map((o, i) => {
          const isSel = selected.includes(o.id);
          return (
            <Pressable
              key={o.id}
              onPress={() => onChoose(o.id)}
              accessibilityRole={multi ? "checkbox" : "radio"}
              accessibilityState={{ checked: isSel }}
              style={({ pressed }) => [
                s.option,
                isSel
                  ? [{ borderColor: colors.primary, backgroundColor: "rgba(98,71,224,0.08)" }, shadow.sm]
                  : { borderColor: "transparent", backgroundColor: "rgba(242,234,219,0.7)" },
                pressed && { transform: [{ translateY: 1 }] },
              ]}
            >
              <View style={[s.letter, { backgroundColor: LETTER_COLORS[i % 4] }, shadow.fill]}>
                <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 19, color: colors.text }}>
                  {String.fromCharCode(65 + i)}
                </Text>
              </View>
              <Text style={[s.optionText, { color: isSel ? colors.primary : colors.text }]}>{o.content}</Text>
              <View
                style={[
                  s.state,
                  { borderRadius: multi ? radius.md : 16 },
                  isSel ? { borderColor: colors.primary, backgroundColor: colors.primary } : null,
                ]}
              >
                {isSel ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

function ResultView({
  quizTitle,
  questions,
  answers,
  result,
  onRetry,
}: {
  quizTitle: string;
  questions: QuizQuestion[];
  answers: Record<string, string[]>;
  result: QuizResult;
  onRetry: () => void;
}) {
  const passed = result.passed;
  const fg = passed ? colors.text : colors.secondaryForeground;
  const byQuestion = new Map(result.results.map((r) => [r.question_id, r]));
  const shownScore = useCountUp(Math.round(result.score));
  return (
    <>
      <Plop style={[s.score, { backgroundColor: passed ? colors.mint : colors.secondary }, shadow.fill]}>
        <View style={s.scoreDisc} />
        {passed ? <CrumbBurst /> : null}
        <Pop delay={120}>
          <View style={[s.scoreTile, shadow.md]}>
            <Ionicons name={passed ? "trophy" : "leaf"} size={48} color={passed ? colors.warning : colors.success} />
          </View>
        </Pop>
        <Text style={[ui.h2, { color: fg, textAlign: "center" }]}>
          {passed ? "Xuất sắc, bạn đã đạt!" : "Chưa đạt, thử lại nhé!"}
        </Text>
        <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 72, lineHeight: 78, color: fg }}>
          {shownScore}
          <Text style={{ fontSize: 32, opacity: 0.6 }}>/100</Text>
        </Text>
        <Text style={[ui.lead, { color: fg }]}>
          Đúng{" "}
          <Text style={{ fontFamily: fonts.bodyHeavy }}>
            {result.correct_answers_count}/{result.total_questions}
          </Text>{" "}
          câu hỏi · Cao nhất {Math.round(result.highest_score)}
        </Text>
        <View style={{ alignSelf: "stretch", gap: space(2.5), marginTop: space(2) }}>
          <Button title="Làm lại" icon="refresh" onPress={onRetry} />
          <Button
            title="Về bài học"
            icon="book"
            variant="outline"
            onPress={() => router.back()}
            style={{ borderColor: "transparent" }}
          />
        </View>
      </Plop>

      <Text style={[ui.h2, { marginTop: space(2) }]}>Xem lại đáp án · {quizTitle}</Text>
      {questions.map((qq, idx) => {
        const res = byQuestion.get(qq.id);
        const ok = Boolean(res?.is_correct);
        const selected = answers[qq.id] ?? [];
        const { passage, prompt } = splitQuestion(qq.content);
        return (
          <Plop key={qq.id} index={idx}>
            <Card style={{ padding: space(5), gap: space(3.5) }}>
              <View style={{ flexDirection: "row", gap: space(3), alignItems: "flex-start" }}>
                <View style={[s.verdict, { backgroundColor: ok ? colors.success : colors.danger }]}>
                  <Ionicons name={ok ? "checkmark" : "close"} size={22} color="#fff" />
                </View>
                <View style={{ flex: 1, gap: space(1) }}>
                  <Text style={[ui.caption, { fontSize: 13 }]}>
                    Câu {idx + 1} · {ok ? "Chính xác" : "Chưa đúng"}
                  </Text>
                  {passage ? (
                    <Text style={ui.muted} numberOfLines={4}>
                      {passage}
                    </Text>
                  ) : null}
                  <Text style={{ fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: colors.text }}>
                    {prompt}
                  </Text>
                </View>
              </View>
              {qq.options.map((o, i) => {
                const isCorrect = res?.correct_option_ids.includes(o.id);
                const isSel = selected.includes(o.id);
                const tone = isCorrect
                  ? { border: colors.success, bg: "rgba(17,134,95,0.1)", dot: colors.success, fg: "#fff" }
                  : isSel
                    ? { border: colors.danger, bg: "rgba(214,52,61,0.08)", dot: colors.danger, fg: "#fff" }
                    : { border: "transparent", bg: "rgba(242,234,219,0.6)", dot: colors.surface, fg: colors.textMuted };
                return (
                  <View key={o.id} style={[s.review, { borderColor: tone.border, backgroundColor: tone.bg }]}>
                    <View style={[s.reviewLetter, { backgroundColor: tone.dot }]}>
                      <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 15, color: tone.fg }}>
                        {String.fromCharCode(65 + i)}
                      </Text>
                    </View>
                    <Text style={[ui.body, { flex: 1, fontFamily: fonts.bodyBold }]}>{o.content}</Text>
                    {isCorrect ? <Ionicons name="checkmark-circle" size={22} color={colors.success} /> : null}
                    {isSel && !isCorrect ? <Ionicons name="close-circle" size={22} color={colors.danger} /> : null}
                  </View>
                );
              })}
            </Card>
          </Plop>
        );
      })}
    </>
  );
}

const s = StyleSheet.create({
  timer: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(1.5),
    height: 44,
    paddingHorizontal: space(3.5),
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  progressWrap: { borderRadius: radius.full, backgroundColor: colors.surface, padding: 4 },
  qPill: {
    height: 40,
    justifyContent: "center",
    paddingHorizontal: space(4),
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  hint: {
    borderRadius: radius.full,
    backgroundColor: colors.surface2,
    paddingHorizontal: space(3.5),
    paddingVertical: space(2),
  },
  passage: { gap: space(2), borderRadius: radius.lg, backgroundColor: "rgba(242,234,219,0.6)", padding: space(4) },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3.5),
    minHeight: 64,
    borderWidth: 3,
    borderRadius: radius.lg,
    padding: space(2.5),
    paddingRight: space(3.5),
  },
  letter: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  optionText: { flex: 1, fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 24 },
  state: {
    width: 32,
    height: 32,
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  mapCell: { width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  score: { borderRadius: radius.xl, padding: space(5), alignItems: "center", gap: space(2), overflow: "hidden" },
  scoreDisc: {
    position: "absolute",
    left: -40,
    top: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  scoreTile: {
    width: 88,
    height: 88,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-6deg" }],
    marginBottom: space(2),
  },
  verdict: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  review: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    minHeight: 56,
    borderWidth: 3,
    borderRadius: radius.lg,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  reviewLetter: { width: 32, height: 32, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
