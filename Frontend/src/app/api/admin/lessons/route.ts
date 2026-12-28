import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { fetchAllLessons } from "@/lib/all-lessons";
import { backendErrorResponse, contentApi } from "@/lib/backend-client";
import type { Lesson } from "@/types/content";

export async function GET(req: Request) {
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
      { error: { code: "FORBIDDEN", message: "Quyền truy cập bị từ chối." } },
      { status: 403 },
    );
  }

  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const level = url.searchParams.get("level") ?? "";
  const categoryId = url.searchParams.get("category_id") ?? "";

  const filters: Record<string, string> = {};
  if (q) filters.q = q;
  if (level && level !== "all") filters.level = level;
  if (categoryId) filters.category_id = categoryId;

  try {
    const items = await fetchAllLessons(user, filters);
    return NextResponse.json({ items, total: items.length, page: 1, size: items.length });
  } catch (err) {
    return backendErrorResponse(err);
  }
}

export async function POST(req: Request) {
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
      { error: { code: "FORBIDDEN", message: "Chỉ Admin và Editor mới có quyền tạo bài học." } },
      { status: 403 },
    );
  }

  try {
    const body = await req.json();
    const data = await contentApi.post<Lesson>("/lessons", body, { user });
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    return backendErrorResponse(err);
  }
}
