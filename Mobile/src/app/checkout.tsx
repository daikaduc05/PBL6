import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as React from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { BankAppPicker, SaveQrButton } from "@/components/bank-pay";
import { Float, Plop, Pop } from "@/components/motion";
import { Banner, Button, Card, Page, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { setPendingPayment, usePendingPayment } from "@/lib/pending-payment";
import { useCheckout, useProfile } from "@/lib/queries";
import { colors, fonts, formatVnd, radius, shadow, space } from "@/lib/theme";
import { PLAN } from "@/types/api";

// Same list as VIP_PERKS in Frontend/src/types/api.ts.
const VIP_PERKS = ["Không giới hạn bài học VIP", "Không quảng cáo", "Hỗ trợ ưu tiên", "Huy hiệu VIP trên hồ sơ"];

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
      <Text style={[ui.body, { flex: 1, fontFamily: fonts.bodyHeavy }]} selectable>
        {value}
      </Text>
      <Ionicons
        name={copied ? "checkmark" : "copy-outline"}
        size={18}
        color={copied ? colors.success : colors.primary}
      />
    </Pressable>
  );
}

export default function CheckoutScreen() {
  const profile = useProfile();
  const checkout = useCheckout();
  // The order lives on the device, not in this screen: the user leaves for a
  // banking app, and Android may kill the app before the payment lands.
  // PaymentWatcher in the root layout polls for it and marks it paid.
  const pending = usePendingPayment(profile.data?.id);
  const tx = pending?.tx ?? null;
  const [error, setError] = React.useState<string | null>(null);
  const done = Boolean(pending?.paid);

  async function start() {
    setError(null);
    const me = profile.data;
    if (!me) {
      setError("Chưa tải được thông tin tài khoản, vui lòng thử lại.");
      return;
    }
    try {
      const order = await checkout.mutateAsync(PLAN.code);
      await setPendingPayment({ tx: order, userId: me.id, vipBefore: me.vip_expired_at, createdAt: Date.now() });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (done) {
    return (
      <Page>
        <ScrollView style={ui.screen} contentContainerStyle={[ui.content, { flexGrow: 1, justifyContent: "center" }]}>
          <Plop>
            <Card style={{ alignItems: "center", gap: space(3) }}>
              <Pop>
                <View
                  style={[
                    {
                      width: 88,
                      height: 88,
                      borderRadius: radius.xl,
                      backgroundColor: colors.success,
                      alignItems: "center",
                      justifyContent: "center",
                      transform: [{ rotate: "-6deg" }],
                    },
                    shadow.fill,
                  ]}
                >
                  <Ionicons name="checkmark" size={52} color="#fff" />
                </View>
            </Pop>
              <Text style={ui.h2}>Nâng cấp VIP thành công!</Text>
              <Text style={[ui.body, { textAlign: "center" }]}>Toàn bộ bài học VIP đã được mở khoá cho bạn.</Text>
              <Button
                title="Bắt đầu học"
                onPress={() => {
                  void setPendingPayment(null);
                  router.replace("/");
                }}
                style={{ alignSelf: "stretch" }}
              />
            </Card>
          </Plop>
        </ScrollView>
      </Page>
    );
  }

  return (
    <Page>
      <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
        {/* The reward colour owns the plan piece, as on the web checkout. */}
        <Plop
          style={[
            {
              borderRadius: radius.xl,
              padding: space(5),
              gap: space(3),
              backgroundColor: colors.secondary,
              overflow: "hidden",
            },
            shadow.fill,
          ]}
        >
          <View
            style={{
              position: "absolute",
              left: -40,
              top: -40,
              width: 150,
              height: 150,
              borderRadius: 75,
              backgroundColor: "rgba(255,255,255,0.3)",
            }}
          />
          <Float
            rotate={-8}
            style={[
              {
                width: 72,
                height: 72,
                borderRadius: radius.xl,
                backgroundColor: colors.surface,
                alignItems: "center",
                justifyContent: "center",
              },
              shadow.md,
            ]}
          >
            <Ionicons name="trophy" size={38} color={colors.warning} />
          </Float>
          <Text style={[ui.h2, { color: colors.secondaryForeground }]}>{PLAN.name}</Text>
          <Text
            style={{ fontFamily: fonts.displayHeavy, fontSize: 40, lineHeight: 46, color: colors.secondaryForeground }}
          >
            {formatVnd(PLAN.amount)}
            <Text style={{ fontSize: 18, opacity: 0.7 }}> / {PLAN.duration_days} ngày</Text>
          </Text>
          <View
            style={[
              {
                gap: space(2.5),
                borderRadius: radius.lg,
                backgroundColor: "rgba(255,252,245,0.88)",
                padding: space(4),
              },
              shadow.sm,
            ]}
          >
            {VIP_PERKS.map((t) => (
              <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: colors.success,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="checkmark" size={16} color="#fff" />
                </View>
                <Text style={[ui.body, { flex: 1 }]}>{t}</Text>
              </View>
            ))}
          </View>
        </Plop>

        {error ? <Banner tone="error" text={error} /> : null}

        {!tx ? (
          <Button
            title="Tạo mã thanh toán"
            icon="qr-code"
            size="lg"
            onPress={start}
            loading={checkout.isPending || profile.isLoading}
          />
        ) : (
          <Plop>
            <Card style={{ alignItems: "center", gap: space(3) }}>
              <Text style={ui.h3}>Quét mã VietQR bằng ứng dụng ngân hàng</Text>
              <Image
                source={{ uri: tx.qr_code_url }}
                contentFit="contain"
                style={{ width: 260, height: 260, borderRadius: radius.md, backgroundColor: "#fff" }}
              />
              <SaveQrButton tx={tx} />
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
              <BankAppPicker tx={tx} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                <ActivityIndicator color={colors.primary} />
                <Text style={[ui.muted, { flex: 1 }]}>
                  Đang chờ xác nhận thanh toán. Bạn có thể rời app để chuyển khoản, VIP sẽ được cộng thêm{" "}
                  {PLAN.duration_days} ngày trong ít phút.
                </Text>
              </View>
            </Card>
          </Plop>
        )}
      </ScrollView>
    </Page>
  );
}
