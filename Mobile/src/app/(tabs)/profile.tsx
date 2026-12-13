import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as React from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Banner, Button, Card, ErrorView, Field, Loading, VipBadge, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useProfile, useUpdateProfile } from "@/lib/queries";
import { colors, formatDate, space } from "@/lib/theme";

function Row({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(3) }}>
      <Ionicons name={icon} size={22} color={colors.textMuted} />
      <Text style={[ui.body, { flex: 1 }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** Keyed by the user id in the parent: it starts from the saved name without
 * syncing state in an effect, and keeps its success message after a save
 * (re-keying on the name would remount it and drop the message). */
function NameForm({ initial }: { initial: string }) {
  const update = useUpdateProfile();
  const [name, setName] = React.useState(initial);
  const [msg, setMsg] = React.useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function saveName() {
    if (!name.trim()) return setMsg({ tone: "error", text: "Họ tên không được để trống." });
    try {
      await update.mutateAsync(name.trim());
      setMsg({ tone: "success", text: "Đã cập nhật họ tên." });
    } catch (err) {
      setMsg({ tone: "error", text: errorMessage(err) });
    }
  }

  return (
    <Card style={{ gap: space(3) }}>
      <Text style={ui.h3}>Thông tin cá nhân</Text>
      {msg ? <Banner tone={msg.tone} text={msg.text} /> : null}
      <Field label="Họ và tên" value={name} onChangeText={setName} />
      <Button title="Lưu thay đổi" variant="outline" onPress={saveName} loading={update.isPending} disabled={name.trim() === initial} />
    </Card>
  );
}

export default function ProfileScreen() {
  const { logout } = useAuth();
  const profile = useProfile();

  if (profile.isLoading) return <Loading />;
  if (profile.isError || !profile.data)
    return <ErrorView message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />;
  const p = profile.data;

  function confirmLogout() {
    Alert.alert("Đăng xuất", "Bạn có chắc muốn đăng xuất?", [
      { text: "Huỷ", style: "cancel" },
      { text: "Đăng xuất", style: "destructive", onPress: () => logout() },
    ]);
  }

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
          <Text style={[ui.h2, { flex: 1 }]} numberOfLines={1}>
            {p.full_name}
          </Text>
          {p.is_vip ? <VipBadge /> : null}
        </View>
        <Text style={ui.muted}>{p.email}</Text>
        <Text style={ui.muted}>Tham gia ngày {formatDate(p.created_at)}</Text>
      </Card>

      <Card style={{ borderColor: p.is_vip ? colors.secondary : colors.border }}>
        <Text style={ui.h3}>Gói thành viên</Text>
        {p.is_vip ? (
          <Text style={ui.body}>
            Bạn đang là thành viên VIP{p.vip_expired_at ? ` đến ngày ${formatDate(p.vip_expired_at)}` : ""}.
          </Text>
        ) : (
          <Text style={ui.body}>Bạn đang dùng gói thường. Nâng cấp để mở khoá toàn bộ bài học VIP.</Text>
        )}
        <Button
          title={p.is_vip ? "Gia hạn VIP" : "Nâng cấp VIP"}
          variant="vip"
          onPress={() => router.push("/checkout")}
        />
      </Card>

      <NameForm key={p.id} initial={p.full_name} />

      <Card style={{ gap: 0, paddingVertical: space(1) }}>
        <Row icon="key-outline" label="Đổi mật khẩu" onPress={() => router.push("/change-password")} />
        <Row icon="alarm-outline" label="Cài đặt nhắc học" onPress={() => router.push("/notification-settings")} />
      </Card>

      <Button title="Đăng xuất" variant="outline" onPress={confirmLogout} />
    </ScrollView>
  );
}
