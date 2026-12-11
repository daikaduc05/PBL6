import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import { useAuth } from "@/lib/auth";
import { useUnreadCount } from "@/lib/queries";
import { colors } from "@/lib/theme";

type IconName = keyof typeof Ionicons.glyphMap;

function TabIcon({ name, color, size }: { name: IconName; color: ColorValue; size: number }) {
  return <Ionicons name={name} size={size} color={typeof color === "string" ? color : colors.textMuted} />;
}

function icon(name: IconName) {
  return function TabBarIcon({ color, size }: { color: ColorValue; size: number }) {
    return <TabIcon name={name} color={color} size={size} />;
  };
}

export default function TabsLayout() {
  const { status } = useAuth();
  const { data: unread } = useUnreadCount(status === "signedIn");

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Bài học", tabBarIcon: icon("book-outline") }} />
      <Tabs.Screen name="favorites" options={{ title: "Yêu thích", tabBarIcon: icon("heart-outline") }} />
      <Tabs.Screen name="history" options={{ title: "Lịch sử", tabBarIcon: icon("time-outline") }} />
      <Tabs.Screen
        name="notifications"
        options={{
          title: "Thông báo",
          tabBarIcon: icon("notifications-outline"),
          tabBarBadge: unread ? (unread > 99 ? "99+" : unread) : undefined,
        }}
      />
      <Tabs.Screen name="profile" options={{ title: "Tài khoản", tabBarIcon: icon("person-circle-outline") }} />
    </Tabs>
  );
}
