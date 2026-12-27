"use client";

import * as React from "react";
import { MessageCircle, Reply, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogIcon } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/state";
import { Textarea } from "@/components/ui/textarea";
import { useAddComment, useComments, useDeleteComment } from "@/hooks/use-comments";
import { useToast } from "@/hooks/use-toast";
import { ClientApiError } from "@/lib/api-client";
import { formatDate } from "@/lib/utils";
import type { UserProfile } from "@/types/api";
import type { LessonComment } from "@/types/content";

const MAX_LENGTH = 2000;

type Viewer = Pick<UserProfile, "id" | "role">;

/** Every answer below a comment, oldest first: threads are shown one level deep. */
function answersTo(comment: LessonComment): LessonComment[] {
  return comment.replies
    .flatMap((r) => [r, ...answersTo(r)])
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function LessonComments({
  lessonId,
  viewer,
}: {
  lessonId: string;
  viewer: Viewer | undefined;
}) {
  const { data: comments = [], isLoading, isError, refetch } = useComments(lessonId);
  const remove = useDeleteComment(lessonId);
  const { success, error } = useToast();
  const [replyingTo, setReplyingTo] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<LessonComment | null>(null);

  const isStaff = viewer?.role === "ADMIN" || viewer?.role === "EDITOR";
  const canDelete = (c: LessonComment) => isStaff || c.user_id === viewer?.id;
  const total = comments.reduce((n, c) => n + 1 + answersTo(c).length, 0);

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      success("Đã xoá bình luận.");
    } catch (err) {
      error(err instanceof ClientApiError ? err.message : "Không xoá được bình luận.");
    }
    setDeleting(null);
  }

  return (
    <section
      aria-labelledby="comments-title"
      className="space-y-6 rounded-xl bg-surface p-6 shadow-sm sm:p-10"
    >
      <h2 id="comments-title" className="flex items-center gap-3 text-h3 text-text">
        <MessageCircle className="size-6 text-primary" strokeWidth={2.5} aria-hidden />
        Bình luận{total > 0 && ` (${total})`}
      </h2>

      <CommentForm lessonId={lessonId} parentId={null} label="Viết bình luận" />

      {isLoading ? (
        <Skeleton className="h-24" />
      ) : isError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-body-sm text-danger">
            Không tải được bình luận.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Thử lại
          </Button>
        </div>
      ) : comments.length === 0 ? (
        <p className="text-body-sm text-text-muted">
          Chưa có bình luận nào. Hãy là người đầu tiên đặt câu hỏi về bài này.
        </p>
      ) : (
        <ul className="space-y-6">
          {comments.map((comment) => (
            <li key={comment.id} className="space-y-4">
              <CommentItem
                comment={comment}
                onReply={() => setReplyingTo(replyingTo === comment.id ? null : comment.id)}
                onDelete={canDelete(comment) ? () => setDeleting(comment) : undefined}
              />
              {(comment.replies.length > 0 || replyingTo === comment.id) && (
                <div className="space-y-4 border-l-2 border-border pl-4 sm:ml-4 sm:pl-6">
                  {comment.replies.length > 0 && (
                    <ul className="space-y-4">
                      {answersTo(comment).map((answer) => (
                        <li key={answer.id}>
                          <CommentItem
                            comment={answer}
                            onDelete={canDelete(answer) ? () => setDeleting(answer) : undefined}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  {replyingTo === comment.id && (
                    <CommentForm
                      lessonId={lessonId}
                      parentId={comment.id}
                      label={`Trả lời ${comment.author_name ?? "bình luận"}`}
                      autoFocus
                      onDone={() => setReplyingTo(null)}
                    />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        dismissible={!remove.isPending}
        title="Xoá bình luận?"
        description={
          deleting?.replies.length
            ? "Bình luận và các câu trả lời bên dưới sẽ bị xoá vĩnh viễn."
            : "Bình luận sẽ bị xoá vĩnh viễn."
        }
        icon={
          <DialogIcon tone="danger">
            <Trash2 aria-hidden />
          </DialogIcon>
        }
        footer={
          <>
            <Button variant="outline" disabled={remove.isPending} onClick={() => setDeleting(null)}>
              Huỷ
            </Button>
            <Button
              variant="destructive"
              loading={remove.isPending}
              onClick={() => void confirmDelete()}
            >
              Xoá
            </Button>
          </>
        }
      />
    </section>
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
    <article className="space-y-1">
      <p className="text-body-sm text-text-muted">
        <span className="font-bold text-text">{comment.author_name ?? "Người dùng"}</span>
        {" · "}
        <time dateTime={comment.created_at}>{formatDate(comment.created_at)}</time>
      </p>
      <p className="whitespace-pre-wrap text-body text-text [overflow-wrap:anywhere]">
        {comment.content}
      </p>
      {(onReply || onDelete) && (
        <div className="-ml-3 flex gap-1">
          {onReply && (
            <Button variant="ghost" size="sm" onClick={onReply}>
              <Reply className="size-4" aria-hidden />
              Trả lời
            </Button>
          )}
          {onDelete && (
            <Button
              variant="ghost"
              size="sm"
              className="text-danger hover:bg-danger/10 hover:text-danger"
              onClick={onDelete}
            >
              <Trash2 className="size-4" aria-hidden />
              Xoá
            </Button>
          )}
        </div>
      )}
    </article>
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
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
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
    <form onSubmit={submit} className="space-y-3">
      <Textarea
        ref={inputRef}
        aria-label={label}
        placeholder={`${label}…`}
        rows={3}
        maxLength={MAX_LENGTH}
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      {add.isError && (
        <p role="alert" className="text-body-sm font-semibold text-danger">
          {add.error instanceof ClientApiError ? add.error.message : "Không gửi được bình luận."}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onDone && (
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>
            Huỷ
          </Button>
        )}
        <Button type="submit" size="sm" loading={add.isPending} disabled={!content.trim()}>
          Gửi
        </Button>
      </div>
    </form>
  );
}
