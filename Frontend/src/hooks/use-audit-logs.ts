"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { PaginatedAuditLogs } from "@/types/api";

export function useAuditLogs(params: { page: number; action: string }) {
  const query = new URLSearchParams({ page: String(params.page), action: params.action });
  return useQuery({
    queryKey: ["admin", "audit-logs", params],
    queryFn: () => api.get<PaginatedAuditLogs>(`/api/admin/audit-logs?${query}`),
  });
}
