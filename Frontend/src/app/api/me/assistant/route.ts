import { learningApi, proxyToBackend } from "@/lib/backend-client";
import type { AssistantStatus } from "@/types/coach";

export async function GET() {
  return proxyToBackend((user) => learningApi.get<AssistantStatus>("/me/assistant", { user }));
}
