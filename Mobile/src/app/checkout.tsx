import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as React from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { Banner, Button, Card, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useCheckout, useProfile, useVipWatch } from "@/lib/queries";
import { colors, formatVnd, radius, space } from "@/lib/theme";
import { PLAN, type CheckoutResponse } from "@/types/api";

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <Pressable
      onPress={async () => {
        await Clipboard.setStringAsync(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      style={{ flexDirection: "row", alignItems: "center", paddingVertical: space(2), gap: space(2) }}
    >
      <Text style={[ui.muted, { width: 110 }]}>{label}</Text>
      <Text style={[ui.body, { flex: 1, fontWeight: "600" }]} selectable>
        {value}
      </Text>
      <Ionicons name={copied ? "checkmark" : "copy-outline"} size={18} color={copied ? colors.success : colors.primary} />
    </Pressable>
  );
}

export default function CheckoutScreen() {
  const profile = useProfile();
  const checkout = useCheckout();
  const [tx, setTx] = React.useState<CheckoutResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  // A VIP renewing already has is_vip=true, so only watch for the flip when
  // the account was not VIP at the moment the payment code was created.
  const [awaitVip, setAwaitVip] = React.useState(false);
  const watch = useVipWatch(Boolean(tx) && awaitVip);
  const done = Boolean(tx) && awaitVip && watch.data?.is_vip;

  async function start() {
    setError(null);
    try {
      setAwaitVip(profile.data?.is_vip === false);
      setTx(await checkout.mutateAsync(PLAN.code));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (done) {
    return (
      <ScrollView style={ui.screen} contentContainerStyle={[ui.content, { flexGrow: 1, justifyContent: "center" }]}>
        <Card style={{ alignItems: "center", gap: space(3) }}>
          <Ionicons name="checkmark-circle" size={64} color={colors.success} />
          <Text style={ui.h2}>Nâng cấp VIP thành công!</Text>
          <Text style={[ui.body, { textAlign: "center" }]}>Toàn bộ bài học VIP đã được mở khoá cho bạn.</Text>
          <Button title="Bắt đầu học" onPress={() => router.replace("/")} style={{ alignSelf: "stretch" }} />
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      <Card style={{ borderColor: colors.secondary, gap: space(2) }}>
        <Text style={ui.h2}>{PLAN.name}</Text>
        <Text style={{ fontSize: 32, fontWeight: "800", color: colors.text }}>{formatVnd(PLAN.amount)}</Text>
        <Text style={ui.muted}>cho {PLAN.duration_days} ngày sử dụng</Text>
        {["Mở khoá toàn bộ bài học VIP", "Làm mọi bài kiểm tra", "Luyện nghe không giới hạn"].map((t) => (
          <View key={t} style={{ flexDirection: "row", gap: space(2) }}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={ui.body}>{t}</Text>
          </View>
        ))}
      </Card>

      {error ? <Banner tone="error" text={error} /> : null}

      {!tx ? (
        <Button title="Tạo mã thanh toán" variant="vip" onPress={start} loading={checkout.isPending} />
      ) : (
        <Card style={{ alignItems: "center", gap: space(3) }}>
          <Text style={ui.h3}>Quét mã VietQR bằng ứng dụng ngân hàng</Text>
          <Image
            source={{ uri: tx.qr_code_url }}
            contentFit="contain"
            style={{ width: 260, height: 260, borderRadius: radius.md, backgroundColor: "#fff" }}
          />
          <View style={{ alignSelf: "stretch" }}>
            <CopyRow label="Số tiền" value={formatVnd(tx.amount)} />
            <CopyRow label="Ngân hàng" value={tx.bank_code} />
            <CopyRow label="Số tài khoản" value={tx.bank_account_number} />
            <CopyRow label="Nội dung CK" value={tx.transfer_content} />
          </View>
          <Banner
            tone="info"
            text="Giữ nguyên nội dung chuyển khoản để hệ thống tự nhận diện giao dịch. Chạm vào từng dòng để sao chép."
          />
          {awaitVip ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={ui.muted}>Đang chờ xác nhận thanh toán...</Text>
            </View>
          ) : (
            <Text style={[ui.muted, { textAlign: "center" }]}>
              Sau khi chuyển khoản, thời hạn VIP sẽ được cộng thêm {PLAN.duration_days} ngày trong ít phút.
            </Text>
          )}
        </Card>
      )}
    </ScrollView>
  );
}
