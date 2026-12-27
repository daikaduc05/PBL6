import { NextRequest } from "next/server";
import { backendErrorResponse, notificationApi, proxyToBackend } from "@/lib/backend-client";

// PUT /api/notifications/device-token — the mobile app registers the Expo push
// token of the phone the learner signed in on. Every notification after that
// also reaches the phone as a push.
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    return proxyToBackend((user) =>
      notificationApi.put("/notifications/device-token", body, { user }),
    );
  } catch (err) {
    return backendErrorResponse(err);
  }
}

// DELETE /api/notifications/device-token — signed out on the phone.
export async function DELETE() {
  return proxyToBackend((user) => notificationApi.del("/notifications/device-token", { user }));
}
