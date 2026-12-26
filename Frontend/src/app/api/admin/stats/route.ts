import { gatewayApi, proxyToBackend } from "@/lib/backend-client";

/** Admin dashboard numbers. The gateway fans out to the services and merges
 * the result (T11); it also enforces the ADMIN/EDITOR check. */
export async function GET() {
  return proxyToBackend((user) => gatewayApi.get("/admin/stats", { user }));
}
