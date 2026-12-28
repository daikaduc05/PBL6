"use client";

import { useState } from "react";
import {
  Users,
  UserCheck,
  Lock,
  Unlock,
  Crown,
  Plus,
  Mail,
  Search,
  ShieldAlert,
  UserPlus,
} from "lucide-react";
import {
  useAdminStudents,
  useAdminEditors,
  useUpdateUserStatus,
  useUpdateUserVip,
  useCreateEditor,
} from "@/hooks/use-admin-users";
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
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import type { UserProfile } from "@/types/api";

const TH =
  "sticky top-0 whitespace-nowrap bg-surface-2 px-4 py-3 text-left font-display text-[15px] font-bold text-text-muted";

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? "";
  const first = parts.length > 1 ? (parts[0] ?? "") : "";
  return ((first[0] ?? "") + (last[0] ?? "")).toUpperCase() || "?";
}

function PersonCell({ user, tone }: { user: UserProfile; tone: string }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full font-display text-[15px] font-extrabold clay-fill",
          tone,
        )}
      >
        {initials(user.full_name)}
      </span>
      <div className="min-w-0">
        <div className="font-display text-[17px] font-bold leading-snug text-text">
          {user.full_name}
        </div>
        <div className="flex items-center gap-1 text-body-sm text-text-muted">
          <Mail className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{user.email}</span>
        </div>
      </div>
    </div>
  );
}

function LockButton({ locked, onClick }: { locked: boolean; onClick: () => void }) {
  const Icon = locked ? Unlock : Lock;
  return (
    <Button
      variant="ghost"
      size="sm"
      className={
        locked
          ? "text-success hover:bg-success/10 hover:text-success"
          : "text-danger hover:bg-danger/10 hover:text-danger"
      }
      onClick={onClick}
    >
      <Icon className="size-4" aria-hidden /> {locked ? "Mở khóa" : "Khóa"}
    </Button>
  );
}

function TableSkeleton() {
  return (
    <Card className="space-y-3 p-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </Card>
  );
}

export default function AdminUsersPage() {
  const [activeTab, setActiveTab] = useState<"students" | "editors">("students");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data: studentsData, isLoading: isLoadingStudents } = useAdminStudents({
    q: search || undefined,
    status: statusFilter,
  });
  const { data: editors = [], isLoading: isLoadingEditors } = useAdminEditors();

  const updateStatusMutation = useUpdateUserStatus();
  const updateVipMutation = useUpdateUserVip();
  const createEditorMutation = useCreateEditor();
  const { success, error } = useToast();

  // Dialogs
  const [statusModalUser, setStatusModalUser] = useState<UserProfile | null>(null);
  const [lockReason, setLockReason] = useState("");

  const [vipModalUser, setVipModalUser] = useState<UserProfile | null>(null);

  const [isEditorModalOpen, setIsEditorModalOpen] = useState(false);
  const [editorName, setEditorName] = useState("");
  const [editorEmail, setEditorEmail] = useState("");
  const [editorPassword, setEditorPassword] = useState("");

  const students = studentsData?.items || [];
  const hasFilters = search !== "" || statusFilter !== "all";

  function openStatusModal(user: UserProfile) {
    setLockReason("");
    setStatusModalUser(user);
  }

  async function handleToggleStatus() {
    if (!statusModalUser) return;
    const isCurrentlyLocked = statusModalUser.status === "LOCKED";
    const newStatus = isCurrentlyLocked ? "ACTIVE" : "LOCKED";

    try {
      await updateStatusMutation.mutateAsync({
        userId: statusModalUser.id,
        kind: activeTab,
        status: newStatus,
        reason: isCurrentlyLocked ? undefined : lockReason.trim() || undefined,
      });
      success(
        isCurrentlyLocked
          ? `Đã mở khóa tài khoản ${statusModalUser.full_name}!`
          : `Đã khóa tài khoản ${statusModalUser.full_name}!`,
      );
      setStatusModalUser(null);
    } catch {
      error("Có lỗi xảy ra khi cập nhật trạng thái tài khoản.");
    }
  }

  async function handleToggleVip() {
    if (!vipModalUser) return;
    const willBeVip = !vipModalUser.is_vip;

    try {
      await updateVipMutation.mutateAsync({
        userId: vipModalUser.id,
        isVip: willBeVip,
        vipExpiredAt: willBeVip
          ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          : null,
      });
      success(
        willBeVip
          ? `Đã cấp VIP thành công cho ${vipModalUser.full_name}!`
          : `Đã thu hồi gói VIP của ${vipModalUser.full_name}!`,
      );
      setVipModalUser(null);
    } catch {
      error("Có lỗi xảy ra khi cập nhật gói VIP.");
    }
  }

  async function handleCreateEditor(e: React.FormEvent) {
    e.preventDefault();
    if (!editorEmail.trim() || !editorName.trim()) {
      error("Vui lòng điền đầy đủ họ tên và email.");
      return;
    }

    try {
      await createEditorMutation.mutateAsync({
        full_name: editorName.trim(),
        email: editorEmail.trim(),
        password: editorPassword || "Editor@123456",
      });
      success("Đã tạo tài khoản biên tập viên mới thành công!");
      setIsEditorModalOpen(false);
      setEditorName("");
      setEditorEmail("");
      setEditorPassword("");
    } catch {
      error("Có lỗi xảy ra khi tạo tài khoản biên tập viên.");
    }
  }

  const tabs = [
    { id: "students" as const, label: "Học viên", count: students.length, icon: UserCheck },
    { id: "editors" as const, label: "Biên tập viên", count: editors.length, icon: ShieldAlert },
  ];

  const isLockAction = statusModalUser?.status !== "LOCKED";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quản trị người dùng"
        description="Quản lý tài khoản học viên, trạng thái, gói VIP và đội ngũ biên tập."
        actions={
          activeTab === "editors" && (
            <Button onClick={() => setIsEditorModalOpen(true)}>
              <Plus className="size-5" strokeWidth={2.5} aria-hidden />
              Tạo biên tập viên
            </Button>
          )
        }
      />

      {/* Tabs: a clay segmented control */}
      <div
        role="tablist"
        aria-label="Loại người dùng"
        className="inline-flex max-w-full gap-1 overflow-x-auto rounded-lg bg-surface-2 p-1.5"
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                "clay-press flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-4 font-display text-[17px] font-bold",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-surface text-primary shadow-sm" : "text-text-muted hover:text-text",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {t.label}
              <span
                className={cn(
                  "tabular rounded-full px-2 py-0.5 text-caption",
                  active ? "bg-primary text-primary-foreground" : "bg-surface text-text-muted",
                )}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {activeTab === "students" && (
        <div role="tabpanel" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:max-w-2xl">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <Input
                type="search"
                aria-label="Tìm học viên"
                placeholder="Tìm theo tên hoặc email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-12"
              />
            </div>
            <Select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="ACTIVE">Hoạt động</option>
              <option value="LOCKED">Đã khóa</option>
            </Select>
          </div>

          {isLoadingStudents ? (
            <TableSkeleton />
          ) : students.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Không tìm thấy học viên"
              description={
                hasFilters ? "Thử từ khóa hoặc trạng thái khác." : "Chưa có học viên nào đăng ký."
              }
              action={
                hasFilters && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                    }}
                  >
                    Đặt lại bộ lọc
                  </Button>
                )
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-body-sm">
                  <thead>
                    <tr>
                      <th className={TH}>Học viên</th>
                      <th className={TH}>Gói</th>
                      <th className={TH}>Trạng thái</th>
                      <th className={TH}>Ngày tham gia</th>
                      <th className={`${TH} text-right`}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => {
                      const isLocked = student.status === "LOCKED";
                      return (
                        <tr
                          key={student.id}
                          className="border-t-2 border-surface-2 transition-colors hover:bg-primary/5"
                        >
                          <td className="px-4 py-3">
                            <PersonCell
                              user={student}
                              tone={
                                student.is_vip
                                  ? "bg-secondary text-secondary-foreground"
                                  : "bg-primary text-primary-foreground"
                              }
                            />
                          </td>
                          <td className="px-4 py-3">
                            {student.is_vip ? (
                              <VipBadge />
                            ) : (
                              <Badge variant="neutral">Thường</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {isLocked ? (
                              <Badge variant="danger">
                                <Lock className="size-3.5" aria-hidden /> Đã khóa
                              </Badge>
                            ) : (
                              <Badge variant="success">
                                <UserCheck className="size-3.5" aria-hidden /> Hoạt động
                              </Badge>
                            )}
                          </td>
                          <td className="tabular px-4 py-3 text-text-muted">
                            {new Date(student.created_at).toLocaleDateString("vi-VN")}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className={student.is_vip ? "text-warning" : "text-primary"}
                                onClick={() => setVipModalUser(student)}
                              >
                                <Crown className="size-4" aria-hidden />
                                {student.is_vip ? "Hủy VIP" : "Cấp VIP"}
                              </Button>
                              <LockButton
                                locked={isLocked}
                                onClick={() => openStatusModal(student)}
                              />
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
        </div>
      )}

      {activeTab === "editors" && (
        <div role="tabpanel">
          {isLoadingEditors ? (
            <TableSkeleton />
          ) : editors.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="Chưa có biên tập viên"
              description="Tạo tài khoản đầu tiên để đội ngũ có thể soạn bài học."
              action={
                <Button onClick={() => setIsEditorModalOpen(true)}>
                  <Plus className="size-5" aria-hidden />
                  Tạo biên tập viên
                </Button>
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-body-sm">
                  <thead>
                    <tr>
                      <th className={TH}>Biên tập viên</th>
                      <th className={TH}>Vai trò</th>
                      <th className={TH}>Trạng thái</th>
                      <th className={TH}>Ngày tạo</th>
                      <th className={`${TH} text-right`}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {editors.map((editor) => (
                      <tr
                        key={editor.id}
                        className="border-t-2 border-surface-2 transition-colors hover:bg-primary/5"
                      >
                        <td className="px-4 py-3">
                          <PersonCell user={editor} tone="bg-clay-sky text-text" />
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="info">Biên tập viên</Badge>
                        </td>
                        <td className="px-4 py-3">
                          {editor.status === "ACTIVE" ? (
                            <Badge variant="success">
                              <UserCheck className="size-3.5" aria-hidden /> Hoạt động
                            </Badge>
                          ) : (
                            <Badge variant="danger">
                              <Lock className="size-3.5" aria-hidden />{" "}
                              {editor.status === "LOCKED" ? "Đã khóa" : "Ngừng hoạt động"}
                            </Badge>
                          )}
                        </td>
                        <td className="tabular px-4 py-3 text-text-muted">
                          {new Date(editor.created_at).toLocaleDateString("vi-VN")}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <LockButton
                            locked={editor.status === "LOCKED"}
                            onClick={() => openStatusModal(editor)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Lock / unlock */}
      <Dialog
        open={statusModalUser !== null}
        onClose={() => setStatusModalUser(null)}
        dismissible={!updateStatusMutation.isPending}
        title={isLockAction ? "Khóa tài khoản?" : "Mở khóa tài khoản?"}
        description={
          statusModalUser && (
            <>
              <span className="font-bold text-text">{statusModalUser.full_name}</span> (
              {statusModalUser.email})
              {isLockAction
                ? " sẽ không thể đăng nhập cho tới khi được mở khóa."
                : " sẽ đăng nhập và sử dụng lại bình thường."}
            </>
          )
        }
        icon={
          isLockAction ? (
            <DialogIcon tone="danger">
              <Lock aria-hidden />
            </DialogIcon>
          ) : (
            <DialogIcon tone="success">
              <Unlock aria-hidden />
            </DialogIcon>
          )
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={updateStatusMutation.isPending}
              onClick={() => setStatusModalUser(null)}
            >
              Hủy
            </Button>
            <Button
              variant={isLockAction ? "destructive" : "success"}
              loading={updateStatusMutation.isPending}
              onClick={handleToggleStatus}
            >
              {isLockAction ? "Khóa tài khoản" : "Mở khóa ngay"}
            </Button>
          </>
        }
      >
        {isLockAction && (
          <div className="space-y-1.5">
            <Label htmlFor="lock-reason">Lý do khóa tài khoản (tùy chọn)</Label>
            <Textarea
              id="lock-reason"
              data-autofocus
              rows={2}
              placeholder={
                activeTab === "editors"
                  ? "VD: Không còn trong đội ngũ biên tập..."
                  : "VD: Vi phạm quy chuẩn bình luận..."
              }
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
            />
          </div>
        )}
      </Dialog>

      {/* VIP */}
      <Dialog
        open={vipModalUser !== null}
        onClose={() => setVipModalUser(null)}
        dismissible={!updateVipMutation.isPending}
        title={vipModalUser?.is_vip ? "Thu hồi quyền VIP?" : "Cấp VIP thủ công"}
        description={
          vipModalUser && (
            <>
              <span className="font-bold text-text">{vipModalUser.full_name}</span>
              {vipModalUser.is_vip
                ? " sẽ trở về học viên thường và không thể mở các bài học VIP."
                : " được dùng toàn bộ bài học VIP trong 30 ngày mà không cần thanh toán."}
            </>
          )
        }
        icon={
          <DialogIcon tone={vipModalUser?.is_vip ? "danger" : "warning"}>
            <Crown aria-hidden />
          </DialogIcon>
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={updateVipMutation.isPending}
              onClick={() => setVipModalUser(null)}
            >
              Hủy
            </Button>
            <Button
              variant={vipModalUser?.is_vip ? "destructive" : "secondary"}
              loading={updateVipMutation.isPending}
              onClick={handleToggleVip}
            >
              {vipModalUser?.is_vip ? "Xác nhận thu hồi" : "Cấp VIP 30 ngày"}
            </Button>
          </>
        }
      />

      {/* Create editor */}
      <Dialog
        open={isEditorModalOpen}
        onClose={() => setIsEditorModalOpen(false)}
        dismissible={!createEditorMutation.isPending}
        title="Thêm biên tập viên"
        description="Biên tập viên có thể soạn bài học và gửi chúng vào hàng đợi kiểm duyệt."
        icon={
          <DialogIcon tone="primary">
            <UserPlus aria-hidden />
          </DialogIcon>
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={createEditorMutation.isPending}
              onClick={() => setIsEditorModalOpen(false)}
            >
              Hủy
            </Button>
            <Button type="submit" form="editor-form" loading={createEditorMutation.isPending}>
              Tạo tài khoản
            </Button>
          </>
        }
      >
        <form id="editor-form" onSubmit={handleCreateEditor} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="editor-name">
              Họ và tên <span className="text-danger">*</span>
            </Label>
            <Input
              id="editor-name"
              data-autofocus
              type="text"
              placeholder="VD: Nguyễn Văn Biên Tập"
              value={editorName}
              onChange={(e) => setEditorName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="editor-email">
              Email đăng nhập <span className="text-danger">*</span>
            </Label>
            <Input
              id="editor-email"
              type="email"
              placeholder="VD: editor@domain.com"
              value={editorEmail}
              onChange={(e) => setEditorEmail(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="editor-password">Mật khẩu ban đầu</Label>
            <Input
              id="editor-password"
              type="password"
              placeholder="Mặc định: Editor@123456"
              value={editorPassword}
              onChange={(e) => setEditorPassword(e.target.value)}
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
