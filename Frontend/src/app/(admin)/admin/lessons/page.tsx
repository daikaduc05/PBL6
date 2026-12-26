"use client";

import { useState } from "react";
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  Send,
  Eye,
  CheckCircle2,
  Clock,
  XCircle,
  FileEdit,
  FileText,
  Search,
} from "lucide-react";
import {
  useAdminLessons,
  useCreateLesson,
  useUpdateLesson,
  useDeleteLesson,
  useSubmitLesson,
} from "@/hooks/use-admin-lessons";
import { useAdminCategories } from "@/hooks/use-admin-categories";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge, VipBadge } from "@/components/ui/badge";
import { Dialog, DialogIcon } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Skeleton } from "@/components/ui/state";
import { LessonBody, markdownExcerpt } from "@/components/feature/lesson-body";
import { useToast } from "@/hooks/use-toast";
import { levelInfo } from "@/lib/lesson";
import type { Lesson, LessonLevel, LessonAccess } from "@/types/content";

const TH =
  "sticky top-0 whitespace-nowrap bg-surface-2 px-4 py-3 text-left font-display text-[15px] font-bold text-text-muted";

function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  if (s === "published") {
    return (
      <Badge variant="success">
        <CheckCircle2 className="size-3.5" aria-hidden /> Xuất bản
      </Badge>
    );
  }
  if (s === "pending") {
    return (
      <Badge variant="warning">
        <Clock className="size-3.5" aria-hidden /> Chờ duyệt
      </Badge>
    );
  }
  if (s === "rejected") {
    return (
      <Badge variant="danger">
        <XCircle className="size-3.5" aria-hidden /> Từ chối
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      <FileEdit className="size-3.5" aria-hidden /> Bản nháp
    </Badge>
  );
}

function LevelBadge({ level }: { level: string }) {
  const info = levelInfo(level);
  return <Badge variant={info.badge}>{info.label}</Badge>;
}

type PendingAction = { kind: "delete" | "submit"; lesson: Lesson } | null;

export default function AdminLessonsPage() {
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data, isLoading } = useAdminLessons({
    q: search || undefined,
    level: levelFilter !== "all" ? levelFilter : undefined,
  });
  const { data: categories = [] } = useAdminCategories();

  const createMutation = useCreateLesson();
  const updateMutation = useUpdateLesson();
  const deleteMutation = useDeleteLesson();
  const submitMutation = useSubmitLesson();
  const { success, error } = useToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewLesson, setPreviewLesson] = useState<Lesson | null>(null);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  // Form states
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [level, setLevel] = useState<LessonLevel>("easy");
  const [access, setAccess] = useState<LessonAccess>("public");
  const [body, setBody] = useState("");

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const isActing = deleteMutation.isPending || submitMutation.isPending;

  const lessons = data?.items || [];
  const filtered = lessons.filter((l) => {
    if (statusFilter === "all") return true;
    return l.status.toLowerCase() === statusFilter.toLowerCase();
  });
  const hasFilters = search !== "" || levelFilter !== "all" || statusFilter !== "all";

  function resetFilters() {
    setSearch("");
    setLevelFilter("all");
    setStatusFilter("all");
  }

  function openCreateModal() {
    setEditingLesson(null);
    setTitle("");
    setCategoryId(categories[0]?.id || "");
    setLevel("easy");
    setAccess("public");
    setBody("");
    setIsModalOpen(true);
  }

  function openEditModal(lesson: Lesson) {
    setEditingLesson(lesson);
    setTitle(lesson.title);
    setCategoryId(lesson.category_id);
    setLevel(lesson.level);
    setAccess(lesson.access);
    setBody(lesson.body || "");
    setIsModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      error("Tiêu đề bài học không được để trống.");
      return;
    }
    if (!categoryId) {
      error("Vui lòng chọn danh mục.");
      return;
    }

    try {
      if (editingLesson) {
        await updateMutation.mutateAsync({
          id: editingLesson.id,
          title: title.trim(),
          category_id: categoryId,
          level,
          access,
          body: body.trim(),
        });
        success("Đã cập nhật bài học thành công!");
      } else {
        await createMutation.mutateAsync({
          title: title.trim(),
          category_id: categoryId,
          level,
          access,
          body: body.trim(),
        });
        success("Đã tạo bài học mới ở trạng thái bản nháp!");
      }
      setIsModalOpen(false);
    } catch {
      error("Có lỗi xảy ra khi lưu bài học.");
    }
  }

  async function handleConfirmAction() {
    if (!pendingAction) return;
    const { kind, lesson } = pendingAction;
    try {
      if (kind === "delete") {
        await deleteMutation.mutateAsync(lesson.id);
        success("Đã xóa bài học thành công.");
      } else {
        await submitMutation.mutateAsync(lesson.id);
        success("Đã gửi bài học vào hàng đợi kiểm duyệt!");
      }
      setPendingAction(null);
    } catch {
      error(kind === "delete" ? "Không thể xóa bài học này." : "Không thể gửi duyệt bài học.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản lý bài học"
        description="Soạn thảo bài học nháp và gửi duyệt xuất bản cho học viên."
        actions={
          <Button onClick={openCreateModal}>
            <Plus className="size-5" strokeWidth={2.5} aria-hidden />
            Soạn bài học mới
          </Button>
        }
      />

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-muted"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Tìm bài học"
            placeholder="Tìm bài học..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-12"
          />
        </div>
        <Select
          aria-label="Lọc theo cấp độ"
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
        >
          <option value="all">Tất cả cấp độ</option>
          <option value="easy">Cơ bản</option>
          <option value="medium">Trung bình</option>
          <option value="hard">Nâng cao</option>
        </Select>
        <Select
          aria-label="Lọc theo trạng thái"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="draft">Bản nháp</option>
          <option value="pending">Chờ duyệt</option>
          <option value="published">Đã xuất bản</option>
          <option value="rejected">Bị từ chối</option>
        </Select>
      </div>

      {isLoading ? (
        <Card className="space-y-3 p-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={hasFilters ? "Không có bài học khớp bộ lọc" : "Chưa có bài học nào"}
          description={
            hasFilters
              ? "Thử đổi từ khóa, cấp độ hoặc trạng thái."
              : "Soạn bài học đầu tiên rồi gửi duyệt để xuất bản."
          }
          action={
            hasFilters ? (
              <Button variant="outline" onClick={resetFilters}>
                Đặt lại bộ lọc
              </Button>
            ) : (
              <Button onClick={openCreateModal}>
                <Plus className="size-5" aria-hidden />
                Soạn bài học mới
              </Button>
            )
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="text-h3 text-text">Danh sách bài học</h2>
            <Badge variant="primary" className="tabular">
              {filtered.length} bài
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-body-sm">
              <thead>
                <tr>
                  <th className={TH}>Bài học</th>
                  <th className={TH}>Cấp độ</th>
                  <th className={TH}>Quyền</th>
                  <th className={TH}>Trạng thái</th>
                  <th className={`${TH} text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((lesson) => {
                  const isDraft = lesson.status.toLowerCase() === "draft";
                  const isRejected = lesson.status.toLowerCase() === "rejected";
                  const canEdit = isDraft || isRejected;

                  return (
                    <tr
                      key={lesson.id}
                      className="border-t-2 border-surface-2 transition-colors hover:bg-primary/5"
                    >
                      <td className="px-4 py-3">
                        <div className="font-display text-[17px] font-bold leading-snug text-text">
                          {lesson.title}
                        </div>
                        <div className="line-clamp-1 max-w-md text-body-sm text-text-muted">
                          {lesson.body ? markdownExcerpt(lesson.body, 110) : "Chưa có nội dung"}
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
                      <td className="px-4 py-3">
                        <StatusBadge status={lesson.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPreviewLesson(lesson)}
                          >
                            <Eye className="size-4" aria-hidden />
                            Xem
                          </Button>
                          {canEdit && (
                            <Button variant="ghost" size="sm" onClick={() => openEditModal(lesson)}>
                              <Pencil className="size-4" aria-hidden />
                              Sửa
                            </Button>
                          )}
                          {isDraft && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setPendingAction({ kind: "submit", lesson })}
                            >
                              <Send className="size-4" aria-hidden />
                              Gửi duyệt
                            </Button>
                          )}
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-10 text-danger hover:bg-danger/10 hover:text-danger"
                              onClick={() => setPendingAction({ kind: "delete", lesson })}
                              aria-label={`Xóa bài học ${lesson.title}`}
                            >
                              <Trash2 className="size-4" aria-hidden />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / Edit */}
      <Dialog
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        dismissible={!isSaving}
        size="lg"
        title={editingLesson ? "Chỉnh sửa bài học" : "Soạn bài học mới"}
        description={
          editingLesson
            ? undefined
            : "Bài học mới được lưu ở trạng thái bản nháp cho tới khi bạn gửi duyệt."
        }
        icon={
          <DialogIcon tone="primary">
            <Pencil aria-hidden />
          </DialogIcon>
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setIsModalOpen(false)}
            >
              Hủy
            </Button>
            <Button type="submit" form="lesson-form" loading={isSaving}>
              {editingLesson ? "Cập nhật bài học" : "Lưu bản nháp"}
            </Button>
          </>
        }
      >
        <form id="lesson-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="lesson-title">
              Tiêu đề bài học <span className="text-danger">*</span>
            </Label>
            <Input
              id="lesson-title"
              data-autofocus
              type="text"
              placeholder="VD: Unit 1: Present Simple Tense & Daily Routines"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="lesson-category">
                Danh mục <span className="text-danger">*</span>
              </Label>
              <Select
                id="lesson-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
              >
                <option value="" disabled>
                  Chọn danh mục
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lesson-level">Cấp độ</Label>
              <Select
                id="lesson-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as LessonLevel)}
              >
                <option value="easy">Cơ bản</option>
                <option value="medium">Trung bình</option>
                <option value="hard">Nâng cao</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lesson-access">Quyền truy cập</Label>
              <Select
                id="lesson-access"
                value={access}
                onChange={(e) => setAccess(e.target.value as LessonAccess)}
              >
                <option value="public">Miễn phí</option>
                <option value="vip">Dành riêng VIP</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lesson-body">Nội dung bài học (Markdown)</Label>
            <Textarea
              id="lesson-body"
              rows={10}
              placeholder={
                "## 1. Ngữ pháp trọng tâm\n- Cấu trúc...\n\n## 2. Từ vựng theo chủ đề..."
              }
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="font-mono text-body-sm"
            />
          </div>
        </form>
      </Dialog>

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
              <StatusBadge status={previewLesson.status} />
            </span>
          )
        }
        icon={
          <DialogIcon tone="primary">
            <FileText aria-hidden />
          </DialogIcon>
        }
        footer={
          <Button variant="outline" onClick={() => setPreviewLesson(null)}>
            Đóng
          </Button>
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

      {/* Delete / submit confirm (replaces the browser confirm()) */}
      <Dialog
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        dismissible={!isActing}
        title={pendingAction?.kind === "delete" ? "Xóa bài học?" : "Gửi bài học đi duyệt?"}
        description={
          <>
            <span className="font-bold text-text">{pendingAction?.lesson.title}</span>
            {pendingAction?.kind === "delete"
              ? " sẽ bị xóa vĩnh viễn."
              : " sẽ vào hàng đợi kiểm duyệt và không thể sửa cho tới khi có kết quả."}
          </>
        }
        icon={
          pendingAction?.kind === "delete" ? (
            <DialogIcon tone="danger">
              <Trash2 aria-hidden />
            </DialogIcon>
          ) : (
            <DialogIcon tone="primary">
              <Send aria-hidden />
            </DialogIcon>
          )
        }
        footer={
          <>
            <Button variant="outline" disabled={isActing} onClick={() => setPendingAction(null)}>
              Hủy
            </Button>
            <Button
              variant={pendingAction?.kind === "delete" ? "destructive" : "primary"}
              loading={isActing}
              onClick={handleConfirmAction}
            >
              {pendingAction?.kind === "delete" ? "Xóa bài học" : "Gửi duyệt"}
            </Button>
          </>
        }
      />
    </div>
  );
}
