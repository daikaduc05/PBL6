import * as React from "react";
import { ScrollView, Switch, Text, View } from "react-native";
import { Banner, Button, Card, ErrorView, Field, Loading, Page, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useNotificationSettings, useUpdateNotificationSettings } from "@/lib/queries";
import { colors, space } from "@/lib/theme";
import type { NotificationSettings } from "@/types/api";

const pad = (n: number) => String(n).padStart(2, "0");

/** The typed number, or null if it is not a whole number from 0 to max. */
function parsePart(text: string, max: number): number | null {
  if (!/^\d{1,2}$/.test(text)) return null;
  const n = Number(text);
  return n <= max ? n : null;
}

function SettingsForm({ initial }: { initial: NotificationSettings }) {
  const update = useUpdateNotificationSettings();
  const [enabled, setEnabled] = React.useState(initial.enable_daily_reminder);
  const [hour, setHour] = React.useState(pad(initial.reminder_hour));
  const [minute, setMinute] = React.useState(pad(initial.reminder_minute));
  const [msg, setMsg] = React.useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function save() {
    setMsg(null);
    const h = parsePart(hour, 23);
    const m = parsePart(minute, 59);
    if (h === null || m === null) {
      setMsg({ tone: "error", text: "Giờ phải từ 0 đến 23 và phút từ 0 đến 59." });
      return;
    }
    try {
      await update.mutateAsync({ enable_daily_reminder: enabled, reminder_hour: h, reminder_minute: m });
      setHour(pad(h));
      setMinute(pad(m));
      setMsg({ tone: "success", text: "Đã lưu cài đặt nhắc học." });
    } catch (err) {
      setMsg({ tone: "error", text: errorMessage(err) });
    }
  }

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
          <View style={{ flexDirection: "row", gap: space(3) }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Giờ (0-23)"
                value={hour}
                onChangeText={setHour}
                editable={enabled}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Phút (0-59)"
                value={minute}
                onChangeText={setMinute}
                editable={enabled}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
              />
            </View>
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
