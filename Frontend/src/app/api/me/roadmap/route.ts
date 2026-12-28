import type { NextRequest } from "next/server";
import { learningApi, proxyToBackend } from "@/lib/backend-client";
import type { Roadmap } from "@/types/coach";

export async function GET() {
  return proxyToBackend((user) => learningApi.get<Roadmap | null>("/me/roadmap", { user }));
}

export async function PUT(req: NextRequest) {
  return proxyToBackend(async (user) =>
    learningApi.put<Roadmap>("/me/roadmap", await req.json(), { user }),
  );
}

export async function DELETE() {
  return proxyToBackend((user) => learningApi.delete("/me/roadmap", { user }));
}
