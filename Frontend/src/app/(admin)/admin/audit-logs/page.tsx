"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import { useAuditLogs } from "@/hooks/use-audit-logs";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/state";

const ACTION_LABELS: Record<string, string> = {
  STUDENT_UPDATE: "Sửa thông tin học viên",
  STUDENT_STATUS_CHANGE: "Đổi trạng thái học viên",
  STUDENT_VIP_CHANGE: "Đổi VIP học viên",
  STUDENT_DELETE: "Xóa học viên",
  EDITOR_CREATE: "Tạo biên tập viên",
  EDITOR_UPDATE: "Sửa biên tập viên",
  EDITOR_STATUS_CHANGE: "Đổi trạng thái biên tập viên",
  EDITOR_DELETE: "Xóa biên tập viên",
};

const TH =
  "sticky top-0 whitespace-nowrap bg-surface-2 px-4 py-3 text-left font-display text-[15px] font-bold text-text-muted";

function formatDetails(details: Record<string, unknown> | null): string {
  if (!details) return "—";
  return Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(" · ");
}

export default function AdminAuditLogsPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("all");
  const { data, isLoading, isError, refetch } = useAuditLogs({ page, action });

  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nhật ký thao tác"
        description="Mọi thao tác quản trị trên học viên và biên tập viên, mới nhất ở trên cùng."
        actions={
          <Select
            aria-label="Lọc theo thao tác"
            wrapperClassName="w-full sm:w-72"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Tất cả thao tác</option>
            {Object.entries(ACTION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        }
      />

      {isLoading ? (
        <Card className="space-y-3 p-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </Card>
      ) : isError ? (
        <ErrorState
          title="Không tải được nhật ký"
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Thử lại
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="Chưa có thao tác nào"
          description="Khi quản trị viên thay đổi học viên hoặc biên tập viên, thao tác sẽ xuất hiện ở đây."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-body-sm">
              <thead>
                <tr>
                  <th className={TH}>Thời điểm</th>
                  <th className={TH}>Người thực hiện</th>
                  <th className={TH}>Thao tác</th>
                  <th className={TH}>Đối tượng</th>
                  <th className={TH}>Chi tiết</th>
                  <th className={TH}>Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => (
                  <tr
                    key={log.id}
                    className="border-t-2 border-surface-2 align-top transition-colors hover:bg-primary/5"
                  >
                    <td className="tabular whitespace-nowrap px-4 py-3.5 text-text">
                      {new Date(log.created_at).toLocaleString("vi-VN")}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-text-muted">
                      {log.actor_id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-text">
                      {ACTION_LABELS[log.action] ?? log.action}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-text-muted">
                      {log.target_id ? log.target_id.slice(0, 8) : "—"}
                    </td>
                    <td className="max-w-xs px-4 py-3.5 text-text-muted">
                      {formatDetails(log.details)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={log.result === "SUCCESS" ? "success" : "danger"}>
                        {log.result === "SUCCESS" ? "✓ Thành công" : "✕ Thất bại"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data && data.total > data.size && (
            <div className="flex items-center justify-end gap-3 border-t-2 border-surface-2 px-4 py-3">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="size-4" aria-hidden />
                Trước
              </Button>
              <span className="tabular font-display font-bold text-text-muted">
                Trang {page}/{totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Sau
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
