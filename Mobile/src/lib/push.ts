import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";
import { api } from "@/lib/api";

/**
 * Phone notifications, two ways:
 *
 * - **Remote push** (a real build with Firebase and an EAS project id): the app
 *   registers its Expo push token and the server pushes every notification it
 *   writes, even while the app is closed.
 * - **On-device fallback** (Expo Go, or a build without push set up): the daily
 *   study reminder is scheduled on the phone itself, and new notifications
 *   pop up as a banner while the app is running.
 */

export const STUDY_REMINDER_ID = "study-reminder";

// Show banners even when the app is in the foreground; the in-app list
// refreshes alongside.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
}

/** Expo Go on Android dropped remote push in SDK 53. */
function remotePushAvailable(): boolean {
  // The iOS simulator cannot receive push; an Android emulator with Google
  // Play services can.
  if (Platform.OS === "ios" && !Device.isDevice) return false;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient && Platform.OS === "android") return false;
  return Boolean(projectId());
}

/** The channel the server's pushes name; Android needs it before any notification shows. */
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "Thông báo",
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: "#6247E0",
  });
}

async function askPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export type PushMode = "remote" | "local" | "off";

/**
 * Ask for permission and, where the platform allows, register this phone with
 * the server. Returns how notifications will reach the phone.
 */
export async function setUpPush(): Promise<PushMode> {
  await ensureChannel();
  if (!(await askPermission())) return "off";
  if (!remotePushAvailable()) return "local";
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
    console.info("push: this phone is", token);
    await api.put<void>("/api/notifications/device-token", { token });
    return "remote";
  } catch (err) {
    console.warn("push: could not register this phone, using on-device reminders", err);
    return "local";
  }
}

/** Signed out: stop the server pushing here and drop the on-device reminder. */
export async function tearDownPush(): Promise<void> {
  await Promise.allSettled([
    api.del<void>("/api/notifications/device-token"),
    Notifications.cancelScheduledNotificationAsync(STUDY_REMINDER_ID),
  ]);
}

/**
 * The on-device study reminder, at the learner's chosen time every day.
 * Unlike the server's, it cannot know whether they already studied today.
 */
export async function scheduleLocalReminder(on: boolean, hour: number, minute: number): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(STUDY_REMINDER_ID);
  if (!on) return;
  await Notifications.scheduleNotificationAsync({
    identifier: STUDY_REMINDER_ID,
    content: {
      title: "Đã đến giờ học hôm nay",
      body: "Dành ra mười phút để giữ nhịp học nhé.",
      data: { type: "STUDY_REMINDER" },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: "default" },
  });
}

/** A banner for a notification the app just found in the in-app list. */
export async function showNow(title: string, body: string, data: Record<string, string>): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data },
    trigger: Platform.OS === "android" ? { channelId: "default" } : null,
  });
}
