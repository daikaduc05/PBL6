import Ionicons from "@expo/vector-icons/Ionicons";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { router } from "expo-router";
import * as React from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Float, Plop, PopOnChange } from "@/components/motion";
import { Badge, Button, Card, VipBadge, styles as ui } from "@/components/ui";
import { locate, perWeek } from "@/lib/courses";
import { useFavoriteStatus, useToggleFavorite } from "@/lib/queries";
import { colors, fonts, levelInfo, radius, shadow, space, type } from "@/lib/theme";
import type { Lesson } from "@/types/api";

// ---- Level ------------------------------------------------------------------

/** Level meter: three pips filled up to the lesson's level, beside its label. */
export function LevelPips({ level, color = colors.text }: { level: string; color?: string }) {
  const info = levelInfo(level);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {[1, 2, 3].map((n) => (
          <View
            key={n}
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: color,
              opacity: n <= info.pips ? 1 : 0.25,
            }}
          />
        ))}
      </View>
      <Text style={{ fontFamily: fonts.display, fontSize: 15, lineHeight: 18, color }}>{info.label}</Text>
    </View>
  );
}

export function LevelBadge({ level }: { level: string }) {
  const l = levelInfo(level);
  return <Badge label={l.label} color={l.color} bg={l.bg} />;
}

// ---- Lesson card ------------------------------------------------------------

/** Plain-text excerpt for cards: markdown syntax stripped, whitespace collapsed. */
export function markdownExcerpt(md: string, max = 160): string {
  const text = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+.*$/gm, " ")
    .replace(/^\s*([-*+]|\d+[.)])\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`>|#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, "") + "…" : text;
}

/** Same piece as the web card: a cap in the level's paper colour carrying the
 * level meter, VIP badge and save button, then title, excerpt and call to action. */
export function LessonCard({
  lesson,
  subtitle,
  locked = false,
}: {
  lesson: Lesson;
  subtitle?: string;
  /** VIP lesson and the viewer is not VIP. */
  locked?: boolean;
}) {
  const info = levelInfo(lesson.level);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={lesson.title}
      onPress={() => router.push(`/lessons/${lesson.id}`)}
      style={({ pressed }) => [
        s.lessonCard,
        pressed ? shadow.sm : shadow.md,
        pressed && { transform: [{ translateY: 1 }] },
      ]}
    >
      <View style={[s.cap, { backgroundColor: info.clay }]}>
        <LevelPips level={lesson.level} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
          {lesson.access === "vip" ? <VipBadge /> : null}
          <FavoriteButton lessonId={lesson.id} onClay />
        </View>
      </View>
      <View style={{ padding: space(4), paddingTop: space(3.5), gap: space(2) }}>
        <Text style={ui.h3} numberOfLines={2}>
          {lesson.title}
        </Text>
        <Text style={ui.muted} numberOfLines={3}>
          {subtitle ??
            (lesson.body
              ? markdownExcerpt(lesson.body)
              : "Bài học bao gồm kiến thức trọng tâm, ví dụ thực tế và bài tập trắc nghiệm.")}
        </Text>
        <View style={s.cardFoot}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(1.5) }}>
            {locked ? <Ionicons name="lock-closed" size={16} color={colors.primary} /> : null}
            <Text style={{ fontFamily: fonts.display, fontSize: 17, color: colors.primary }}>
              {locked ? "Cần gói VIP" : "Học ngay"}
            </Text>
          </View>
          <View style={[s.arrow, shadow.fill]}>
            <Ionicons name="arrow-forward" size={20} color={colors.primaryForeground} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export function FavoriteButton({ lessonId, onClay = false }: { lessonId: string; onClay?: boolean }) {
  const { data } = useFavoriteStatus(lessonId);
  const toggle = useToggleFavorite(lessonId);
  const fav = Boolean(data?.is_favorite);
  // Pops when a lesson is saved, not when it is removed (animate-pop on the web).
  const [saves, setSaves] = React.useState(0);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: fav }}
      accessibilityLabel={fav ? "Bỏ yêu thích" : "Lưu vào mục yêu thích"}
      hitSlop={6}
      onPress={() => {
        if (!fav) setSaves((n) => n + 1);
        toggle.mutate(fav);
      }}
      disabled={toggle.isPending}
      style={[s.fav, onClay ? [{ backgroundColor: colors.surface }, shadow.sm] : { backgroundColor: colors.surface2 }]}
    >
      <PopOnChange trigger={saves}>
        <Ionicons
          name={fav ? "bookmark" : "bookmark-outline"}
          size={20}
          color={fav ? colors.primary : colors.textMuted}
        />
      </PopOnChange>
    </Pressable>
  );
}

// ---- Audio ------------------------------------------------------------------

function mmss(sec: number): string {
  const t = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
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
        <Pressable
          onPress={toggle}
          style={[s.playBtn, shadow.fill]}
          accessibilityLabel={status.playing ? "Tạm dừng" : "Phát"}
        >
          <Ionicons name={status.playing ? "pause" : "play"} size={26} color="#fff" />
        </Pressable>
        <View style={{ flex: 1, gap: space(1.5) }}>
          <Pressable
            onLayout={(e) => setBarWidth(e.nativeEvent.layout.width || 1)}
            onPress={(e) => duration > 0 && player.seekTo((e.nativeEvent.locationX / barWidth) * duration)}
            style={s.audioTrack}
            accessibilityLabel="Tua audio"
          >
            <View style={[s.audioFill, { width: `${progress * 100}%` }]} />
          </Pressable>
          <Text style={[ui.muted, { fontFamily: fonts.bodyBold }]}>
            {mmss(status.currentTime)} / {mmss(duration)}
            {status.isBuffering ? "  · đang tải" : ""}
          </Text>
        </View>
        <Pressable
          onPress={() => player.seekTo(Math.max(0, status.currentTime - 5))}
          hitSlop={8}
          accessibilityLabel="Lùi 5 giây"
        >
          <Ionicons name="play-back" size={22} color={colors.textMuted} />
        </Pressable>
      </View>
    </Card>
  );
}

// ---- VIP gate ---------------------------------------------------------------

const VIP_PERKS = [
  "Mở khoá toàn bộ bài học nâng cao & phân tích ngữ pháp chuyên sâu",
  "Trọn bộ bài kiểm tra trắc nghiệm có giải thích đáp án chi tiết",
  "Tải và luyện nghe không giới hạn audio phát âm chuẩn bản xứ",
];

/** The reward colour owns this whole piece: a sunshine-yellow slab and a crown. */
export function VipGate() {
  return (
    <Plop style={[s.vip, shadow.fill]}>
      <View style={[s.vipDisc]} />
      <View style={{ alignItems: "center", gap: space(4) }}>
        <View>
          <Float rotate={-8} style={[s.crownTile, shadow.md]}>
            <Ionicons name="trophy" size={46} color={colors.warning} />
          </Float>
          <View style={s.lockDot}>
            <Ionicons name="lock-closed" size={18} color={colors.surface} />
          </View>
        </View>
        <Text style={[ui.h2, { textAlign: "center", color: colors.secondaryForeground }]}>
          Nội dung dành riêng cho thành viên VIP
        </Text>
        <Text style={[ui.body, { textAlign: "center", color: colors.secondaryForeground, opacity: 0.8 }]}>
          Bài học này chứa kiến thức nâng cao và tài liệu chuyên sâu dành cho học viên đăng ký gói VIP.
        </Text>
        <View style={[s.perks, shadow.sm]}>
          {VIP_PERKS.map((p) => (
            <View key={p} style={{ flexDirection: "row", gap: space(3) }}>
              <View style={s.check}>
                <Ionicons name="checkmark" size={16} color="#fff" />
              </View>
              <Text style={[ui.body, { flex: 1 }]}>{p}</Text>
            </View>
          ))}
        </View>
        <Button
          title="Nâng cấp VIP ngay"
          icon="trophy"
          iconRight="arrow-forward"
          size="lg"
          onPress={() => router.push("/checkout")}
          style={{ alignSelf: "stretch" }}
        />
        <Text style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: colors.secondaryForeground, opacity: 0.75 }}>
          Kích hoạt tức thì · Học mọi lúc mọi nơi
        </Text>
      </View>
    </Plop>
  );
}

// ---- Course position ------------------------------------------------------

/** "TOEIC 450 · Tuần 2 · Bài 5/24" with previous/next, when the lesson belongs to a course. */
export function CourseNav({ id }: { id: string }) {
  const position = locate(id);
  if (!position) return null;
  const { course, index, previous, next } = position;
  const week = Math.floor(index / perWeek) + 1;
  return (
    <Card style={{ gap: space(3) }}>
      <Pressable onPress={() => router.push(`/courses/${course.slug}`)} accessibilityRole="link">
        <Text style={{ fontFamily: fonts.bodyHeavy, fontSize: 15, color: colors.primary }}>
          {course.name} · Tuần {week} · Bài {index + 1}/{course.lessons.length}
        </Text>
      </Pressable>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {previous ? (
          <Pressable onPress={() => router.replace(`/lessons/${previous.id}`)} hitSlop={8}>
            <Text style={s.navLink}>← Bài trước</Text>
          </Pressable>
        ) : (
          <View />
        )}
        <Pressable onPress={() => router.replace(next ? `/lessons/${next.id}` : `/courses/${course.slug}`)} hitSlop={8}>
          <Text style={s.navLink}>{next ? "Bài tiếp →" : "Xem tiến độ →"}</Text>
        </Pressable>
      </View>
    </Card>
  );
}

// ---- Lesson body: the Markdown subset editors use (same parser as the web) --

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: ListItem[] }
  | { kind: "quote"; text: string }
  | { kind: "code"; text: string }
  | { kind: "table"; header: string[]; rows: string[][] }
  | { kind: "rule" };

interface ListItem {
  text: string;
  children: ListItem[];
  ordered: boolean;
}

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

function splitRow(line: string) {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
}

function parse(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (trimmed === "") {
      i++;
      continue;
    }
    if (trimmed.startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith("```")) buf.push(lines[i++]!);
      i++;
      blocks.push({ kind: "code", text: buf.join("\n") });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1]!.length, text: heading[2]!.trim() });
      i++;
      continue;
    }
    if (/^([-*_])\1{2,}$/.test(trimmed.replace(/\s/g, ""))) {
      blocks.push({ kind: "rule" });
      i++;
      continue;
    }
    if (trimmed.startsWith("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1]!)) {
      const header = splitRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) rows.push(splitRow(lines[i++]!));
      blocks.push({ kind: "table", header, rows });
      continue;
    }
    if (trimmed.startsWith(">")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith(">")) {
        buf.push(lines[i++]!.trim().replace(/^>\s?/, ""));
      }
      blocks.push({ kind: "quote", text: buf.join(" ") });
      continue;
    }
    if (LIST_RE.test(line)) {
      const root: ListItem[] = [];
      const firstIndent = LIST_RE.exec(line)![1]!.length;
      const stack: { indent: number; items: ListItem[] }[] = [{ indent: firstIndent, items: root }];
      while (i < lines.length) {
        const l = lines[i]!;
        const m = LIST_RE.exec(l);
        const top = stack[stack.length - 1]!;
        if (!m) {
          const prev = top.items[top.items.length - 1];
          if (l.trim() !== "" && /^\s+/.test(l) && prev) {
            prev.text += " " + l.trim();
            i++;
            continue;
          }
          break;
        }
        const indent = m[1]!.replace(/\t/g, "  ").length;
        while (stack.length > 1 && indent < stack[stack.length - 1]!.indent) stack.pop();
        const level = stack[stack.length - 1]!;
        const prev = level.items[level.items.length - 1];
        const item: ListItem = { text: m[3]!, children: [], ordered: /\d/.test(m[2]!) };
        if (indent > level.indent && prev) {
          prev.children.push(item);
          stack.push({ indent, items: prev.children });
        } else {
          level.items.push(item);
        }
        i++;
      }
      blocks.push({ kind: "list", ordered: root[0]?.ordered ?? false, items: root });
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length) {
      const l = lines[i]!;
      const t = l.trim();
      if (t === "" || /^#{1,6}\s/.test(t) || LIST_RE.test(l) || t.startsWith(">") || t.startsWith("```")) break;
      buf.push(t);
      i++;
    }
    blocks.push({ kind: "paragraph", text: buf.join("\n") });
  }
  return blocks;
}

const INLINE_RE =
  /(\*\*([^*]+?)\*\*|__([^_]+?)__|`([^`]+?)`|\*([^*\s][^*]*?)\*|_([^_\s][^_]*?)_|\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\))/g;

/** **bold**, *italic*, `code` and [links] as nested Text spans. A link to a
 * path in the app (Leo links lessons as /lessons/<id>) opens that screen. */
function inline(text: string, keyPrefix = ""): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const k = `${keyPrefix}i${n++}`;
    if (m[2] ?? m[3]) {
      out.push(
        <Text key={k} style={{ fontFamily: fonts.bodyHeavy, color: colors.primaryDeep }}>
          {inline((m[2] ?? m[3])!, k)}
        </Text>,
      );
    } else if (m[4]) {
      out.push(
        <Text key={k} style={s.code}>
          {m[4]}
        </Text>,
      );
    } else if (m[5] ?? m[6]) {
      out.push(
        <Text key={k} style={{ fontStyle: "italic" }}>
          {inline((m[5] ?? m[6])!, k)}
        </Text>,
      );
    } else if (m[7]) {
      out.push(
        <Text
          key={k}
          accessibilityRole="link"
          onPress={() => openLink(m[8]!)}
          style={{ color: colors.primary, fontFamily: fonts.bodyHeavy, textDecorationLine: "underline" }}
        >
          {m[7]}
        </Text>,
      );
    }
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function openLink(href: string) {
  if (href.startsWith("/")) router.push(href as never);
  else void Linking.openURL(href);
}

function List({ items, ordered, depth = 0 }: { items: ListItem[]; ordered: boolean; depth?: number }) {
  return (
    <View style={{ gap: space(2), paddingLeft: depth ? space(4) : 0 }}>
      {items.map((it, i) => (
        <View key={i} style={{ gap: space(2) }}>
          <View style={{ flexDirection: "row", gap: space(2.5) }}>
            {ordered ? (
              <Text style={[s.bodyLg, { fontFamily: fonts.bodyHeavy, color: colors.primary, minWidth: 22 }]}>
                {i + 1}.
              </Text>
            ) : (
              <View style={[s.bullet, depth ? { backgroundColor: colors.tangerine } : null]} />
            )}
            <Text style={[s.bodyLg, { flex: 1 }]}>{inline(it.text, `l${depth}-${i}`)}</Text>
          </View>
          {it.children.length ? <List items={it.children} ordered={it.children[0]!.ordered} depth={depth + 1} /> : null}
        </View>
      ))}
    </View>
  );
}

export function LessonBody({ body, style }: { body: string | null; style?: StyleProp<ViewStyle> }) {
  const blocks = React.useMemo(() => (body ? parse(body) : []), [body]);
  if (!body) {
    return <Text style={ui.lead}>Nội dung chi tiết bài học đang được biên soạn.</Text>;
  }
  return (
    <View style={[{ gap: space(4) }, style]}>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "heading":
            return (
              <Text key={i} style={[b.level <= 2 ? ui.h2 : ui.h3, i > 0 && b.level <= 2 && { marginTop: space(3) }]}>
                {inline(b.text, `h${i}`)}
              </Text>
            );
          case "paragraph":
            return (
              <Text key={i} style={s.bodyLg}>
                {inline(b.text, `p${i}`)}
              </Text>
            );
          case "list":
            return <List key={i} items={b.items} ordered={b.ordered} />;
          case "quote":
            return (
              <View key={i} style={s.quote}>
                <Text style={s.bodyLg}>{inline(b.text, `q${i}`)}</Text>
              </View>
            );
          case "code":
            return (
              <ScrollView key={i} horizontal style={s.codeBlock}>
                <Text style={[s.code, { backgroundColor: "transparent" }]}>{b.text}</Text>
              </ScrollView>
            );
          case "table":
            return (
              <ScrollView key={i} horizontal showsHorizontalScrollIndicator>
                <View style={s.table}>
                  {[b.header, ...b.rows].map((row, r) => (
                    <View key={r} style={[s.tr, r === 0 && { backgroundColor: colors.surface2 }, r > 0 && s.trBorder]}>
                      {row.map((cell, c) => (
                        <Text key={c} style={[s.td, r === 0 && { fontFamily: fonts.bodyHeavy }]}>
                          {inline(cell, `t${i}-${r}-${c}`)}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            );
          case "rule":
            return <View key={i} style={{ height: 1, backgroundColor: colors.border }} />;
        }
      })}
    </View>
  );
}

const s = StyleSheet.create({
  lessonCard: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden" },
  cap: {
    height: 60,
    paddingHorizontal: space(4),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: space(1) },
  arrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  fav: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  playBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.sky,
    alignItems: "center",
    justifyContent: "center",
  },
  audioTrack: { height: 10, borderRadius: radius.full, backgroundColor: colors.surface2, overflow: "hidden" },
  audioFill: { height: 10, backgroundColor: colors.sky },
  vip: {
    borderRadius: radius.xl,
    padding: space(5),
    backgroundColor: colors.secondary,
    overflow: "hidden",
  },
  vipDisc: {
    position: "absolute",
    left: -48,
    top: -48,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  crownTile: {
    width: 88,
    height: 88,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  lockDot: {
    position: "absolute",
    right: -8,
    bottom: -8,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  perks: {
    alignSelf: "stretch",
    gap: space(2.5),
    borderRadius: radius.lg,
    backgroundColor: "rgba(255,252,245,0.88)",
    padding: space(4),
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  navLink: { fontFamily: fonts.bodyHeavy, fontSize: 15, color: colors.primary },
  bodyLg: { ...type.bodyLg, fontSize: 17, lineHeight: 27, color: colors.text },
  bullet: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 10 },
  quote: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(98,71,224,0.15)",
    backgroundColor: "rgba(98,71,224,0.05)",
    paddingHorizontal: space(4),
    paddingVertical: space(3),
  },
  code: { fontFamily: "monospace", fontSize: 14, backgroundColor: colors.surface2, color: colors.text },
  codeBlock: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    padding: space(3),
  },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: "hidden" },
  tr: { flexDirection: "row" },
  trBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  td: { ...type.bodySm, width: 150, paddingHorizontal: space(3), paddingVertical: space(2.5), color: colors.text },
});
