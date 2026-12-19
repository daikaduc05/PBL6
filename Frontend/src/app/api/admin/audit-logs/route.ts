import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { accountApi, backendErrorResponse } from "@/lib/backend-client";
import type { PaginatedAuditLogs } from "@/types/api";

export async function GET(req: Request) {
  const user = await getSession();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Yêu cầu đăng nhập." } },
      { status: 401 },
    );
  }
  if (!user.roles.map((r) => r.toUpperCase()).includes("ADMIN")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Chỉ Admin mới xem được nhật ký." } },
      { status: 403 },
    );
  }

  const incoming = new URL(req.url).searchParams;
  const params = new URLSearchParams({ size: "50", page: incoming.get("page") ?? "1" });
  const action = incoming.get("action");
  if (action && action !== "all") params.set("action", action);

  try {
    const data = await accountApi.get<PaginatedAuditLogs>(`/admin/audit-logs?${params}`, {
      user,
    });
    return NextResponse.json(data);
  } catch (err) {
    return backendErrorResponse(err);
  }
}
