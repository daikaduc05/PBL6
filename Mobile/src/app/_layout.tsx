import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, router, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Loading } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { AuthProvider, useAuth } from "@/lib/auth";
import { colors } from "@/lib/theme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      // 4xx won't fix itself on retry; network blips might.
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
});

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
    <Stack
      screenOptions={{
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        headerBackTitle: "Quay lại",
        contentStyle: { backgroundColor: colors.surface },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="lessons/[id]" options={{ title: "Bài học" }} />
      <Stack.Screen name="quiz/[id]" options={{ title: "Bài kiểm tra" }} />
      <Stack.Screen name="checkout" options={{ title: "Nâng cấp VIP" }} />
      <Stack.Screen name="change-password" options={{ title: "Đổi mật khẩu" }} />
      <Stack.Screen name="notification-settings" options={{ title: "Cài đặt nhắc học" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <AuthGate />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
