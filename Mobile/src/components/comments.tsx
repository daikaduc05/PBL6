// Lesson comments, as Frontend/src/components/feature/lesson-comments.tsx:
// read, write, reply (one level deep) and delete. Staff delete anyone's.
import Ionicons from "@expo/vector-icons/Ionicons";
import * as React from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, Card, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useAddComment, useComments, useDeleteComment } from "@/lib/queries";
import { colors, fonts, formatDate, radius, space } from "@/lib/theme";
import type { LessonComment, UserProfile } from "@/types/api";

const MAX_LENGTH = 2000;

type Viewer = Pick<UserProfile, "id" | "role">;

/** Every answer below a comment, oldest first: threads are shown one level deep. */
function answersTo(comment: LessonComment): LessonComment[] {
  return comment.replies
    .flatMap((r) => [r, ...answersTo(r)])
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function LessonComments({ lessonId, viewer }: { lessonId: string; viewer: Viewer | undefined }) {
  const { data: comments = [], isLoading, isError, refetch } = useComments(lessonId);
  const remove = useDeleteComment(lessonId);
  const [replyingTo, setReplyingTo] = React.useState<string | null>(null);

  const isStaff = viewer?.role === "ADMIN" || viewer?.role === "EDITOR";
  const canDelete = (c: LessonComment) => isStaff || c.user_id === viewer?.id;
  const total = comments.reduce((n, c) => n + 1 + answersTo(c).length, 0);

  function confirmDelete(c: LessonComment) {
    Alert.alert(
      "Xoá bình luận?",
      c.replies.length
        ? "Bình luận và các câu trả lời bên dưới sẽ bị xoá vĩnh viễn."
        : "Bình luận sẽ bị xoá vĩnh viễn.",
      [
        { text: "Huỷ", style: "cancel" },
        {
          text: "Xoá",
          style: "destructive",
          onPress: () =>
            remove.mutate(c.id, {
              onError: (err) => Alert.alert("Không xoá được bình luận", errorMessage(err)),
            }),
        },
      ],
    );
  }

  return (
    <Card style={{ padding: space(5), gap: space(4) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
        <Ionicons name="chatbubble-ellipses" size={22} color={colors.primary} />
        <Text style={ui.h3} accessibilityRole="header">
          Bình luận{total > 0 ? ` (${total})` : ""}
        </Text>
      </View>

      <CommentForm lessonId={lessonId} parentId={null} label="Viết bình luận" />

      {isLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : isError ? (
        <View style={{ gap: space(2) }}>
          <Text style={[ui.body, { color: colors.danger }]}>Không tải được bình luận.</Text>
          <Button title="Thử lại" variant="outline" size="sm" onPress={() => void refetch()} style={{ alignSelf: "flex-start" }} />
        </View>
      ) : comments.length === 0 ? (
        <Text style={[ui.body, { color: colors.textMuted }]}>
          Chưa có bình luận nào. Hãy là người đầu tiên đặt câu hỏi về bài này.
        </Text>
      ) : (
        <View style={{ gap: space(5) }}>
          {comments.map((comment) => {
            const answers = answersTo(comment);
            const replying = replyingTo === comment.id;
            return (
              <View key={comment.id} style={{ gap: space(3) }}>
                <CommentItem
                  comment={comment}
                  onReply={() => setReplyingTo(replying ? null : comment.id)}
                  onDelete={canDelete(comment) ? () => confirmDelete(comment) : undefined}
                />
                {answers.length > 0 || replying ? (
                  <View style={s.thread}>
                    {answers.map((answer) => (
                      <CommentItem
                        key={answer.id}
                        comment={answer}
                        onDelete={canDelete(answer) ? () => confirmDelete(answer) : undefined}
                      />
                    ))}
                    {replying ? (
                      <CommentForm
                        lessonId={lessonId}
                        parentId={comment.id}
                        label={`Trả lời ${comment.author_name ?? "bình luận"}`}
                        autoFocus
                        onDone={() => setReplyingTo(null)}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

function CommentItem({
  comment,
  onReply,
  onDelete,
}: {
  comment: LessonComment;
  onReply?: () => void;
  onDelete?: () => void;
}) {
  return (
    <View style={{ gap: space(1) }}>
      <Text style={s.meta}>
        <Text style={{ fontFamily: fonts.bodyHeavy, color: colors.text }}>{comment.author_name ?? "Người dùng"}</Text>
        {" · "}
        {formatDate(comment.created_at)}
      </Text>
      <Text style={s.content} selectable>
        {comment.content}
      </Text>
      {onReply || onDelete ? (
        <View style={{ flexDirection: "row", gap: space(1), marginLeft: -space(2) }}>
          {onReply ? <Action icon="arrow-undo" label="Trả lời" onPress={onReply} /> : null}
          {onDelete ? <Action icon="trash" label="Xoá" onPress={onDelete} danger /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Action({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const color = danger ? colors.danger : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [s.action, pressed && { backgroundColor: danger ? colors.dangerSoft : colors.primarySoft }]}
    >
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[s.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function CommentForm({
  lessonId,
  parentId,
  label,
  autoFocus,
  onDone,
}: {
  lessonId: string;
  parentId: string | null;
  label: string;
  autoFocus?: boolean;
  onDone?: () => void;
}) {
  const add = useAddComment(lessonId);
  const [content, setContent] = React.useState("");
  const [focused, setFocused] = React.useState(false);

  function submit() {
    if (!content.trim() || add.isPending) return;
    add.mutate(
      { content: content.trim(), parent_id: parentId },
      {
        onSuccess: () => {
          setContent("");
          onDone?.();
        },
      },
    );
  }

  return (
    <View style={{ gap: space(2) }}>
      <TextInput
        accessibilityLabel={label}
        placeholder={`${label}…`}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        multiline
        maxLength={MAX_LENGTH}
        autoFocus={autoFocus}
        value={content}
        onChangeText={setContent}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[ui.input, s.textarea, focused && { borderColor: colors.primary }]}
      />
      {add.isError ? <Text style={ui.errorText}>{errorMessage(add.error)}</Text> : null}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: space(2) }}>
        {onDone ? <Button title="Huỷ" variant="ghost" size="sm" onPress={onDone} /> : null}
        <Button title="Gửi" icon="send" size="sm" loading={add.isPending} disabled={!content.trim()} onPress={submit} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  thread: {
    gap: space(4),
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    paddingLeft: space(4),
    marginLeft: space(1),
  },
  meta: { fontFamily: fonts.body, fontSize: 14, color: colors.textMuted },
  content: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: colors.text },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(1.5),
    minHeight: 36,
    paddingHorizontal: space(2),
    borderRadius: radius.md,
  },
  actionText: { fontFamily: fonts.bodyBold, fontSize: 14 },
  textarea: { minHeight: 88, paddingTop: space(3), textAlignVertical: "top" },
});
