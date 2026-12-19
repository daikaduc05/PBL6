"use client";

import { useState } from "react";
import { Loader2, ScrollText } from "lucide-react";
import { useAuditLogs } from "@/hooks/use-audit-logs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
  const { data, isLoading, isError } = useAuditLogs({ page, action });

  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle className="flex items-center gap-2">
          <ScrollText className="size-5" />
          Nhật ký thao tác quản trị
        </CardTitle>
        <select
          className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-body-sm"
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
        </select>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-6 animate-spin text-text-muted" />
          </div>
        ) : isError ? (
          <p className="py-10 text-center text-text-muted">Không tải được nhật ký.</p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-text-muted">Chưa có thao tác nào được ghi lại.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-body-sm">
              <thead>
                <tr className="border-b border-border text-left text-text-muted">
                  <th className="py-2 pr-4 font-medium">Thời điểm</th>
                  <th className="py-2 pr-4 font-medium">Người thực hiện</th>
                  <th className="py-2 pr-4 font-medium">Thao tác</th>
                  <th className="py-2 pr-4 font-medium">Đối tượng</th>
                  <th className="py-2 pr-4 font-medium">Chi tiết</th>
                  <th className="py-2 font-medium">Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => (
                  <tr key={log.id} className="border-b border-border/60 align-top">
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString("vi-VN")}
                    </td>
                    <td className="py-2 pr-4 font-mono text-xs">{log.actor_id.slice(0, 8)}</td>
                    <td className="py-2 pr-4">{ACTION_LABELS[log.action] ?? log.action}</td>
                    <td className="py-2 pr-4 font-mono text-xs">
                      {log.target_id ? log.target_id.slice(0, 8) : "—"}
                    </td>
                    <td className="py-2 pr-4 text-text-muted">{formatDetails(log.details)}</td>
                    <td className="py-2">
                      <Badge variant={log.result === "SUCCESS" ? "success" : "danger"}>
                        {log.result === "SUCCESS" ? "Thành công" : "Thất bại"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > data.size && (
          <div className="mt-4 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Trước
            </Button>
            <span className="text-body-sm text-text-muted">
              Trang {page}/{totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Sau
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
