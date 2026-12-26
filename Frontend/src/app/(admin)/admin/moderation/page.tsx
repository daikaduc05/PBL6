"use client";

import * as React from "react";
import { useState } from "react";
import { Check, Eye, FileText, PartyPopper, RefreshCw, ShieldCheck, X } from "lucide-react";
import { usePendingLessons, useApproveLesson, useRejectLesson } from "@/hooks/use-moderation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, VipBadge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogIcon } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Skeleton } from "@/components/ui/state";
import { LessonBody } from "@/components/feature/lesson-body";
import { useToast } from "@/hooks/use-toast";
import { levelInfo } from "@/lib/lesson";
import { cn } from "@/lib/utils";
import type { Lesson } from "@/types/content";

const TH =
  "sticky top-0 whitespace-nowrap bg-surface-2 px-4 py-3 text-left font-display text-[15px] font-bold text-text-muted";

function formatSubmitted(iso: string) {
  return new Date(iso).toLocaleDateString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function LevelBadge({ level }: { level: string }) {
  const info = levelInfo(level.toLowerCase());
  return <Badge variant={info.badge}>{info.label}</Badge>;
}

export default function ModerationPage() {
  const { data, isLoading, refetch, isRefetching } = usePendingLessons();
  const approveMutation = useApproveLesson();
  const rejectMutation = useRejectLesson();
  const { success, error } = useToast();

  const [previewLesson, setPreviewLesson] = useState<Lesson | null>(null);
  const [approvingLesson, setApprovingLesson] = useState<Lesson | null>(null);
  const [rejectingLesson, setRejectingLesson] = useState<Lesson | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const pendingLessons = data?.items || [];

  async function handleConfirmApprove() {
    if (!approvingLesson) return;
    const lesson = approvingLesson;
    try {
      await approveMutation.mutateAsync(lesson.id);
      success("Đã duyệt và xuất bản bài học thành công!");
      setApprovingLesson(null);
      if (previewLesson?.id === lesson.id) setPreviewLesson(null);
    } catch {
      error("Có lỗi xảy ra khi duyệt bài học.");
    }
  }

  async function handleConfirmReject() {
    if (!rejectingLesson) return;
    try {
      await rejectMutation.mutateAsync({
        lessonId: rejectingLesson.id,
        reason: rejectReason.trim() || undefined,
      });
      success("Đã từ chối bài học.");
      if (previewLesson?.id === rejectingLesson.id) setPreviewLesson(null);
      setRejectingLesson(null);
      setRejectReason("");
    } catch {
      error("Có lỗi xảy ra khi từ chối bài học.");
    }
  }

  const stats = [
    {
      label: "Đang chờ duyệt",
      value: pendingLessons.length,
      note: "Bài học cần xử lý",
      clay: "bg-primary",
    },
    {
      label: "Bài học miễn phí",
      value: pendingLessons.filter((l) => l.access === "public").length,
      note: "Phục vụ mọi học viên",
      clay: "bg-clay-mint",
    },
    {
      label: "Bài học VIP",
      value: pendingLessons.filter((l) => l.access === "vip").length,
      note: "Dành riêng thành viên VIP",
      clay: "bg-secondary",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hàng đợi kiểm duyệt"
        description="Xem xét và phê duyệt các bài học đang chờ xuất bản từ đội ngũ biên tập."
        actions={
          <Button variant="outline" onClick={() => refetch()} disabled={isLoading || isRefetching}>
            <RefreshCw className={cn("size-4", isRefetching && "animate-spin")} aria-hidden />
            Làm mới
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s, idx) => (
          <Card
            key={s.label}
            className="animate-plop flex items-center gap-4 p-5"
            style={{ "--i": idx } as React.CSSProperties}
          >
            <span className={cn("h-12 w-3 shrink-0 rounded-full clay-fill", s.clay)} aria-hidden />
            <div>
              <p className="font-display text-[17px] font-bold text-text-muted">{s.label}</p>
              <p className="tabular font-display text-4xl font-extrabold leading-tight text-text">
                {s.value}
              </p>
              <p className="text-body-sm text-text-muted">{s.note}</p>
            </div>
          </Card>
        ))}
      </div>

      {isLoading ? (
        <Card className="space-y-3 p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </Card>
      ) : pendingLessons.length === 0 ? (
        <EmptyState
          icon={PartyPopper}
          title="Hàng đợi kiểm duyệt trống!"
          description="Tất cả bài học gửi lên đã được duyệt hoặc xử lý xong."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-body-sm">
              <thead>
                <tr>
                  <th className={TH}>Bài học</th>
                  <th className={TH}>Cấp độ</th>
                  <th className={TH}>Quyền truy cập</th>
                  <th className={TH}>Ngày gửi</th>
                  <th className={`${TH} text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {pendingLessons.map((lesson) => (
                  <tr
                    key={lesson.id}
                    className="border-t-2 border-surface-2 transition-colors hover:bg-primary/5"
                  >
                    <td className="px-4 py-3">
                      <div className="font-display text-[17px] font-bold leading-snug text-text">
                        {lesson.title}
                      </div>
                      <div className="font-mono text-xs text-text-muted">
                        ID: {lesson.id.slice(0, 8)}…
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <LevelBadge level={lesson.level} />
                    </td>
                    <td className="px-4 py-3">
                      {lesson.access === "vip" ? (
                        <VipBadge />
                      ) : (
                        <Badge variant="neutral">Miễn phí</Badge>
                      )}
                    </td>
                    <td className="tabular whitespace-nowrap px-4 py-3 text-text-muted">
                      {formatSubmitted(lesson.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewLesson(lesson)}
                        >
                          <Eye className="size-4" aria-hidden />
                          Xem
                        </Button>
                        <Button
                          variant="success"
                          size="sm"
                          onClick={() => setApprovingLesson(lesson)}
                          disabled={approveMutation.isPending}
                        >
                          <Check className="size-4" strokeWidth={2.75} aria-hidden />
                          Duyệt
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setRejectingLesson(lesson)}
                          disabled={rejectMutation.isPending}
                        >
                          <X className="size-4" strokeWidth={2.75} aria-hidden />
                          Từ chối
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Preview */}
      <Dialog
        open={previewLesson !== null}
        onClose={() => setPreviewLesson(null)}
        size="lg"
        title={previewLesson?.title}
        description={
          previewLesson && (
            <span className="mt-1 flex flex-wrap items-center gap-2">
              <LevelBadge level={previewLesson.level} />
              {previewLesson.access === "vip" && <VipBadge />}
              <span className="font-mono text-xs">ID: {previewLesson.id}</span>
            </span>
          )
        }
        icon={
          <DialogIcon tone="primary">
            <FileText aria-hidden />
          </DialogIcon>
        }
        footer={
          previewLesson && (
            <>
              <Button
                variant="destructive"
                onClick={() => {
                  setRejectingLesson(previewLesson);
                  setPreviewLesson(null);
                }}
              >
                <X className="size-4" strokeWidth={2.75} aria-hidden />
                Từ chối
              </Button>
              <Button variant="success" onClick={() => setApprovingLesson(previewLesson)}>
                <Check className="size-4" strokeWidth={2.75} aria-hidden />
                Duyệt xuất bản
              </Button>
            </>
          )
        }
      >
        {previewLesson?.body ? (
          <div className="rounded-md bg-surface-2/60 p-5">
            <LessonBody markdown={previewLesson.body} className="text-body" />
          </div>
        ) : (
          <p className="rounded-md bg-surface-2 p-5 text-text-muted">
            Bài học chưa có nội dung văn bản.
          </p>
        )}
      </Dialog>

      {/* Approve confirm (replaces the browser confirm()) */}
      <Dialog
        open={approvingLesson !== null}
        onClose={() => setApprovingLesson(null)}
        dismissible={!approveMutation.isPending}
        title="Duyệt và xuất bản?"
        description={
          <>
            Bài học <span className="font-bold text-text">{approvingLesson?.title}</span> sẽ hiển
            thị ngay cho học viên.
          </>
        }
        icon={
          <DialogIcon tone="success">
            <ShieldCheck aria-hidden />
          </DialogIcon>
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={approveMutation.isPending}
              onClick={() => setApprovingLesson(null)}
            >
              Hủy
            </Button>
            <Button
              variant="success"
              loading={approveMutation.isPending}
              onClick={handleConfirmApprove}
            >
              Duyệt xuất bản
            </Button>
          </>
        }
      />

      {/* Reject with reason */}
      <Dialog
        open={rejectingLesson !== null}
        onClose={() => setRejectingLesson(null)}
        dismissible={!rejectMutation.isPending}
        title="Từ chối bài học"
        description={
          <>
            Bài học: <span className="font-bold text-text">{rejectingLesson?.title}</span>
          </>
        }
        icon={
          <DialogIcon tone="danger">
            <X aria-hidden />
          </DialogIcon>
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={rejectMutation.isPending}
              onClick={() => setRejectingLesson(null)}
            >
              Hủy
            </Button>
            <Button
              variant="destructive"
              loading={rejectMutation.isPending}
              onClick={handleConfirmReject}
            >
              Xác nhận từ chối
            </Button>
          </>
        }
      >
        <div className="space-y-1.5">
          <Label htmlFor="reason">Lý do từ chối (gửi tới tác giả)</Label>
          <Textarea
            id="reason"
            data-autofocus
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="VD: Cần bổ sung ví dụ minh họa và kiểm tra lại câu số 3..."
          />
        </div>
      </Dialog>
    </div>
  );
}
