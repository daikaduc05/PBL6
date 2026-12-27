import { learningApi, proxyToBackend } from "@/lib/backend-client";
import type { LessonComment } from "@/types/content";

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Context) {
  const { id } = await params;
  return proxyToBackend((user) =>
    learningApi.get<LessonComment[]>(`/lessons/${encodeURIComponent(id)}/comments`, { user }),
  );
}

export async function POST(req: Request, { params }: Context) {
  const { id } = await params;
  return proxyToBackend(async (user) =>
    learningApi.post<LessonComment>(
      `/lessons/${encodeURIComponent(id)}/comments`,
      await req.json(),
      { user },
    ),
  );
}
