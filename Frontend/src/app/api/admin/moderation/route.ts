import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { fetchAllLessons } from "@/lib/all-lessons";
import { backendErrorResponse } from "@/lib/backend-client";

export async function GET() {
  const user = await getSession();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Yêu cầu đăng nhập." } },
      { status: 401 },
    );
  }

  const roles = user.roles.map((r) => r.toUpperCase());
  if (!roles.includes("ADMIN") && !roles.includes("EDITOR")) {
    return NextResponse.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Chỉ Admin và Editor mới có quyền truy cập hàng đợi kiểm duyệt.",
        },
      },
      { status: 403 },
    );
  }

  try {
    const items = await fetchAllLessons(user, { status: "pending" });
    return NextResponse.json({ items, total: items.length });
  } catch (err) {
    return backendErrorResponse(err);
  }
}
