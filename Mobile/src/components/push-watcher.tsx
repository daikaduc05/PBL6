import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import * as React from "react";
import { api } from "@/lib/api";
import { type PushMode, scheduleLocalReminder, setUpPush, showNow, STUDY_REMINDER_ID } from "@/lib/push";
import { useNotificationSettings } from "@/lib/queries";
import type { NotificationPage } from "@/types/api";

/**
 * Mounted while signed in. Registers the phone for push, keeps the on-device
 * reminder in step with the settings, and opens the notification list when a
 * notification is tapped.
 */
export function PushWatcher() {
  const qc = useQueryClient();
  const [mode, setMode] = React.useState<PushMode | null>(null);
  const settings = useNotificationSettings();

  React.useEffect(() => {
    let alive = true;
    void setUpPush().then((m) => alive && setMode(m));
    return () => {
      alive = false;
    };
  }, []);

  // With remote push the server sends the reminder (and skips days already
  // studied), so the on-device one would only double it.
  const s = settings.data;
  React.useEffect(() => {
    if (mode === "remote") void Notifications.cancelScheduledNotificationAsync(STUDY_REMINDER_ID);
    if (mode !== "local" || !s) return;
    void scheduleLocalReminder(s.enable_daily_reminder, s.reminder_hour, s.reminder_minute).catch((err) =>
      console.warn("push: could not schedule the reminder", err),
    );
  }, [mode, s]);

  // Refresh the list and the bell when a push lands, and open the list on tap.
  React.useEffect(() => {
    const refresh = () => void qc.invalidateQueries({ queryKey: ["notifications"] });
    const received = Notifications.addNotificationReceivedListener(refresh);
    const tapped = Notifications.addNotificationResponseReceivedListener(() => {
      refresh();
      router.push("/notifications");
    });
    return () => {
      received.remove();
      tapped.remove();
    };
  }, [qc]);

  // Opened from a tapped notification while the app was closed.
  const launched = Notifications.useLastNotificationResponse();
  const openedFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    const id = launched?.notification.request.identifier;
    if (!id || openedFor.current === id) return;
    openedFor.current = id;
    router.push("/notifications");
  }, [launched]);

  return mode === "local" ? <LocalBanners /> : null;
}

/**
 * Without remote push, show a banner for each notification that turns up in
 * the list while the app is open. Same query as the bell badge, so no extra
 * requests.
 */
function LocalBanners() {
  const newest = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: () => api.get<NotificationPage>("/api/notifications?page=1&size=1&unread_only=false"),
    select: (d) => d.items[0],
    refetchInterval: 60 * 1000,
  });
  // The newest one at start-up is old news; only later arrivals get a banner.
  const seen = React.useRef<string | null | undefined>(undefined);
  const item = newest.data;

  React.useEffect(() => {
    if (!newest.isSuccess) return;
    const id = item?.id ?? null;
    if (seen.current === undefined) {
      seen.current = id;
      return;
    }
    if (!item || id === seen.current) return;
    seen.current = id;
    if (!item.is_read) void showNow(item.title, item.content, { type: item.type, id: item.id });
  }, [newest.isSuccess, item]);

  return null;
}
