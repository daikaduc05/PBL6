import { learningApi, proxyToBackend } from "@/lib/backend-client";
import type { Recommendation } from "@/types/coach";

export async function GET() {
  return proxyToBackend((user) =>
    learningApi.get<Recommendation[]>("/me/recommendations", { user }),
  );
}
