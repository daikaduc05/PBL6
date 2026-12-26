import Ionicons from "@expo/vector-icons/Ionicons";
import * as React from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Banner, Button, Card, ErrorView, Loading, Page, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useNotificationSettings, useUpdateNotificationSettings } from "@/lib/queries";
import { colors, radius, space, fonts } from "@/lib/theme";
import type { NotificationSettings } from "@/types/api";

function SettingsForm({ initial }: { initial: NotificationSettings }) {
  const update = useUpdateNotificationSettings();
  const [enabled, setEnabled] = React.useState(initial.enable_daily_reminder);
  const [hour, setHour] = React.useState(initial.reminder_hour);
  const [msg, setMsg] = React.useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function save() {
    setMsg(null);
    try {
      await update.mutateAsync({ enable_daily_reminder: enabled, reminder_hour: hour });
      setMsg({ tone: "success", text: "Đã lưu cài đặt nhắc học." });
    } catch (err) {
      setMsg({ tone: "error", text: errorMessage(err) });
    }
  }

  const step = (d: number) => setHour((h) => (h + d + 24) % 24);

  return (
    <Page>
      <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
        {msg ? <Banner tone={msg.tone} text={msg.text} /> : null}
        <Card style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
          <View style={{ flex: 1, gap: space(1) }}>
            <Text style={ui.h3}>Nhắc học hằng ngày</Text>
            <Text style={ui.muted}>Nhận thông báo và email nếu hôm đó bạn chưa học.</Text>
          </View>
          <Switch
            value={enabled}
            onValueChange={setEnabled}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.surface}
          />
        </Card>
        <Card style={{ gap: space(3), opacity: enabled ? 1 : 0.5 }}>
          <Text style={ui.h3}>Giờ nhắc (giờ Việt Nam)</Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space(6) }}>
            <Pressable onPress={() => step(-1)} disabled={!enabled} style={stepBtn} accessibilityLabel="Giảm giờ">
              <Ionicons name="remove" size={24} color={colors.primary} />
            </Pressable>
            <Text
              style={{
                fontFamily: fonts.displayHeavy,
                fontSize: 40,
                color: colors.text,
                minWidth: 110,
                textAlign: "center",
              }}
            >
              {String(hour).padStart(2, "0")}:00
            </Text>
            <Pressable onPress={() => step(1)} disabled={!enabled} style={stepBtn} accessibilityLabel="Tăng giờ">
              <Ionicons name="add" size={24} color={colors.primary} />
            </Pressable>
          </View>
        </Card>
        <Button title="Lưu cài đặt" onPress={save} loading={update.isPending} />
      </ScrollView>
    </Page>
  );
}

export default function NotificationSettingsScreen() {
  const settings = useNotificationSettings();
  if (settings.isLoading) return <Loading />;
  if (settings.isError || !settings.data)
    return <ErrorView message={errorMessage(settings.error)} onRetry={() => settings.refetch()} />;
  return <SettingsForm initial={settings.data} />;
}

const stepBtn = {
  width: 48,
  height: 48,
  borderRadius: radius.full,
  borderWidth: 1,
  borderColor: colors.border,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  backgroundColor: colors.background,
};
