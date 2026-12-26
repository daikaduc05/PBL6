import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as React from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import {
  Banner,
  Button,
  Card,
  ErrorView,
  Field,
  Loading,
  Page,
  PageHeader,
  VipBadge,
  styles as ui,
} from "@/components/ui";
import { Plop } from "@/components/motion";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useProfile, useUpdateProfile } from "@/lib/queries";
import { colors, fonts, formatDate, radius, shadow, space } from "@/lib/theme";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const pick = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : parts;
  return pick.map((w) => w[0]!.toUpperCase()).join("") || "?";
}

function Row({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(3) }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.md,
          backgroundColor: colors.primarySoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name={icon} size={22} color={colors.primary} />
      </View>
      <Text style={[ui.body, { flex: 1, fontFamily: fonts.bodyBold }]}>{label}</Text>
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
      <Button
        title="Lưu thay đổi"
        variant="outline"
        onPress={saveName}
        loading={update.isPending}
        disabled={name.trim() === initial}
      />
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
    <Page>
      <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <PageHeader title="Hồ sơ" />
        <Plop index={0}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: space(4), padding: space(5) }}>
            <View
              style={[
                {
                  width: 64,
                  height: 64,
                  borderRadius: radius.lg,
                  backgroundColor: colors.primary,
                  alignItems: "center",
                  justifyContent: "center",
                  transform: [{ rotate: "-6deg" }],
                },
                shadow.fill,
              ]}
            >
              <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 26, color: "#fff" }}>{initials(p.full_name)}</Text>
            </View>
            <View style={{ flex: 1, gap: space(1) }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                <Text style={[ui.h2, { flexShrink: 1 }]} numberOfLines={1}>
                  {p.full_name}
                </Text>
                {p.is_vip ? <VipBadge /> : null}
              </View>
              <Text style={ui.muted}>{p.email}</Text>
              <Text style={ui.caption}>Tham gia ngày {formatDate(p.created_at)}</Text>
            </View>
          </Card>
        </Plop>

        {/* Membership: the reward colour, as everywhere VIP shows up. */}
        <Plop index={1}>
          <View
            style={[
              {
                borderRadius: radius.xl,
                padding: space(5),
                gap: space(3),
                overflow: "hidden",
                backgroundColor: p.is_vip ? colors.secondary : colors.surface,
              },
              p.is_vip ? shadow.fill : shadow.sm,
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
              <View
                style={[
                  {
                    width: 48,
                    height: 48,
                    borderRadius: radius.md,
                    backgroundColor: p.is_vip ? colors.surface : colors.secondary,
                    alignItems: "center",
                    justifyContent: "center",
                    transform: [{ rotate: "-6deg" }],
                  },
                  shadow.sm,
                ]}
              >
                <Ionicons name="trophy" size={26} color={p.is_vip ? colors.warning : colors.secondaryForeground} />
              </View>
              <Text style={[ui.h3, { color: p.is_vip ? colors.secondaryForeground : colors.text }]}>Gói thành viên</Text>
            </View>
            {p.is_vip ? (
              <Text style={[ui.body, { color: colors.secondaryForeground }]}>
                Bạn đang là thành viên VIP{p.vip_expired_at ? ` đến ngày ${formatDate(p.vip_expired_at)}` : ""}.
              </Text>
            ) : (
              <Text style={ui.body}>Bạn đang dùng gói thường. Nâng cấp để mở khoá toàn bộ bài học VIP.</Text>
            )}
            <Button
              title={p.is_vip ? "Gia hạn VIP" : "Nâng cấp VIP"}
              icon="trophy"
              variant={p.is_vip ? "primary" : "secondary"}
              onPress={() => router.push("/checkout")}
            />
          </View>
        </Plop>

        <Plop index={2}>
          <NameForm key={p.id} initial={p.full_name} />
        </Plop>

        <Plop index={3}>
          <Card style={{ gap: 0, paddingVertical: space(1), paddingHorizontal: space(4) }}>
            <Row icon="key-outline" label="Đổi mật khẩu" onPress={() => router.push("/change-password")} />
            <Row icon="alarm-outline" label="Cài đặt nhắc học" onPress={() => router.push("/notification-settings")} />
          </Card>
        </Plop>

        <Button title="Đăng xuất" icon="log-out-outline" variant="outline" onPress={confirmLogout} />
      </ScrollView>
    </Page>
  );
}
