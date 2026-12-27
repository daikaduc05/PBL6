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
 * the list while the app is open. The newest few are fetched once a minute;
 * whatever is newer than what was already on screen gets a banner, so two
 * arriving in the same minute (locked, then unlocked) both show.
 */
function LocalBanners() {
  const latest = useQuery({
    queryKey: ["notifications", "latest"],
    queryFn: () => api.get<NotificationPage>("/api/notifications?page=1&size=10&unread_only=false"),
    select: (d) => d.items,
    refetchInterval: 60 * 1000,
  });
  // Everything there at start-up is old news; only later arrivals get a banner.
  const seen = React.useRef<Set<string> | null>(null);
  const items = latest.data;

  React.useEffect(() => {
    if (!items) return;
    if (seen.current === null) {
      seen.current = new Set(items.map((i) => i.id));
      return;
    }
    const known = seen.current;
    const fresh = items.filter((i) => !known.has(i.id));
    fresh.forEach((i) => known.add(i.id));
    // Oldest first, so the newest ends up on top of the shade.
    for (const i of [...fresh].reverse()) {
      if (!i.is_read) void showNow(i.title, i.content, { type: i.type, id: i.id });
    }
  }, [items]);

  return null;
}
