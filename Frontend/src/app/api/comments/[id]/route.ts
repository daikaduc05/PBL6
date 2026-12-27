import { learningApi, proxyToBackend } from "@/lib/backend-client";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyToBackend((user) =>
    learningApi.delete(`/comments/${encodeURIComponent(id)}`, { user }),
  );
}
