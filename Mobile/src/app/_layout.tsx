import { Baloo2_700Bold, Baloo2_800ExtraBold } from "@expo-google-fonts/baloo-2";
import { Nunito_500Medium, Nunito_700Bold, Nunito_800ExtraBold, useFonts } from "@expo-google-fonts/nunito";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { Stack, router, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as React from "react";
import { AppState, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PushWatcher } from "@/components/push-watcher";
import { Loading } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { AuthProvider, useAuth } from "@/lib/auth";
import { isPaid, setPendingPayment, usePendingPayment } from "@/lib/pending-payment";
import { useProfile, useVipWatch } from "@/lib/queries";
import { colors, shellHeader } from "@/lib/theme";

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      // 4xx won't fix itself on retry; network blips might.
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
});

// React Native has no window focus event: tell React Query when the app comes
// back to the foreground, so stale data (a payment made in a banking app
// meanwhile) is fetched again at once instead of at the next poll.
focusManager.setEventListener((handleFocus) => {
  if (Platform.OS === "web") return undefined;
  const sub = AppState.addEventListener("change", (state) => handleFocus(state === "active"));
  return () => sub.remove();
});

/** Watches the stored VIP order from any screen and opens the success
 * screen when the payment lands, even if the app restarted in between. */
function PaymentWatcher() {
  const profile = useProfile();
  const pending = usePendingPayment(profile.data?.id);
  const watch = useVipWatch(pending);
  const segments = useSegments();
  const onCheckout = (segments[0] as string | undefined) === "checkout";

  React.useEffect(() => {
    if (!pending || pending.paid || !isPaid(watch.data, pending)) return;
    void setPendingPayment({ ...pending, paid: true });
    if (!onCheckout) router.push("/checkout");
  }, [pending, watch.data, onCheckout]);

  return null;
}

/** Sends signed-out users to the login screen and signed-in users away from it. */
function AuthGate() {
  const { status } = useAuth();
  const segments = useSegments();
  const inAuth = segments[0] === "(auth)";

  React.useEffect(() => {
    if (status === "loading") return;
    if (status === "signedOut" && !inAuth) router.replace("/login");
    if (status === "signedIn" && inAuth) router.replace("/");
  }, [status, inAuth]);

  if (status === "loading") return <Loading text="Đang khởi động..." />;

  return (
    <>
      {status === "signedIn" ? (
        <>
          <PaymentWatcher />
          <PushWatcher />
        </>
      ) : null}
      <Stack
        screenOptions={{
          ...shellHeader,
          headerBackTitle: "Quay lại",
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="lessons/[id]" options={{ title: "Bài học" }} />
        <Stack.Screen name="courses/[slug]" options={{ title: "Lộ trình" }} />
        <Stack.Screen name="quiz/[id]" options={{ title: "Bài kiểm tra" }} />
        {/* Opened from the bell in the tab header, as on the web. */}
        <Stack.Screen name="notifications" options={{ title: "Thông báo" }} />
        <Stack.Screen name="coach" options={{ title: "Leo, trợ lý học tập" }} />
        <Stack.Screen name="checkout" options={{ title: "Nâng cấp VIP" }} />
        <Stack.Screen name="change-password" options={{ title: "Đổi mật khẩu" }} />
        <Stack.Screen name="notification-settings" options={{ title: "Cài đặt nhắc học" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Nunito_500Medium,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Baloo2_700Bold,
    Baloo2_800ExtraBold,
  });
  const ready = loaded || Boolean(error);

  React.useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // Without the fonts every heading would flash in the system face first;
  // if they fail to load the app still starts, in the system face.
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="light" />
          <AuthGate />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
