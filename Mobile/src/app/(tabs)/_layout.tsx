import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs, router } from "expo-router";
import * as React from "react";
import { Pressable, Text, View, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CoachLauncher } from "@/components/coach";
import { Wiggle } from "@/components/motion";
import { useAuth } from "@/lib/auth";
import { useUnreadCount } from "@/lib/queries";
import { colors, fonts, shellHeader } from "@/lib/theme";

type IconName = keyof typeof Ionicons.glyphMap;

function icon(active: IconName, idle: IconName) {
  return function TabBarIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return (
      <Ionicons
        name={focused ? active : idle}
        size={size}
        color={typeof color === "string" ? color : colors.textMuted}
      />
    );
  };
}

/** The web header's bell: unread count on a sunshine-yellow dot. */
function Bell({ unread }: { unread: number }) {
  // Rings (animate-wiggle) when the unread count goes up, not on every render.
  const [seen, setSeen] = React.useState(unread);
  const [rings, setRings] = React.useState(0);
  if (unread !== seen) {
    // Adjusting state while rendering, React's pattern for "react to a prop change".
    setSeen(unread);
    if (unread > seen) setRings(rings + 1);
  }
  return (
    <Pressable
      onPress={() => router.push("/notifications")}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
      style={{ marginRight: 16, width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
    >
      <Wiggle trigger={rings}>
        <Ionicons name="notifications" size={24} color={colors.primaryForeground} />
      </Wiggle>
      {unread ? (
        <View
          style={{
            position: "absolute",
            top: 2,
            right: 0,
            minWidth: 20,
            height: 20,
            paddingHorizontal: 4,
            borderRadius: 10,
            backgroundColor: colors.secondary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontFamily: fonts.bodyHeavy, fontSize: 11, color: colors.secondaryForeground }}>
            {unread > 99 ? "99+" : unread}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function TabsLayout() {
  const { status } = useAuth();
  const { data: unread } = useUnreadCount(status === "signedIn");
  const insets = useSafeAreaInsets();
  const tabBarHeight = 64 + insets.bottom;

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          ...shellHeader,
          headerRight: () => <Bell unread={unread ?? 0} />,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: { fontFamily: fonts.bodyBold, fontSize: 12 },
          // Leave room for the Android gesture bar / iOS home indicator.
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            height: tabBarHeight,
            paddingTop: 6,
            paddingBottom: insets.bottom,
          },
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen name="courses" options={{ title: "Khóa học", tabBarIcon: icon("school", "school-outline") }} />
        <Tabs.Screen name="index" options={{ title: "Bài học", tabBarIcon: icon("book", "book-outline") }} />
        <Tabs.Screen
          name="favorites"
          options={{ title: "Yêu thích", tabBarIcon: icon("bookmark", "bookmark-outline") }}
        />
        <Tabs.Screen
          name="history"
          options={{ title: "Tiến độ", tabBarIcon: icon("stats-chart", "stats-chart-outline") }}
        />
        <Tabs.Screen name="profile" options={{ title: "Hồ sơ", tabBarIcon: icon("person", "person-outline") }} />
      </Tabs>
      {/* Leo, the study coach, on every tab, as on every page of the web. */}
      {status === "signedIn" ? <CoachLauncher bottom={tabBarHeight} /> : null}
    </View>
  );
}
