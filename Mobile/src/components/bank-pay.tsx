import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import * as React from "react";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import { Banner, Button, styles as ui } from "@/components/ui";
import { API_BASE_URL } from "@/lib/api";
import { colors, fonts, radius, space } from "@/lib/theme";
import type { CheckoutResponse } from "@/types/api";

/**
 * Helpers for paying a VietQR order from the same phone the app runs on,
 * where the user cannot point a camera at their own screen.
 */

// ---- Save the QR to the photo library -----------------------------------------

type SaveState = "idle" | "saving" | "saved" | "shared" | "denied" | "failed";

async function addToLibrary(uri: string): Promise<"saved" | "denied"> {
  if (Platform.OS === "android") {
    // Android 10+ lets an app add its own picture to the gallery without any
    // permission, and Expo Go on Android refuses to ask for one at all.
    await MediaLibrary.Asset.create(uri);
    return "saved";
  }
  // Write-only: the app only adds the picture, it never reads the library.
  const perm = await MediaLibrary.requestPermissionsAsync(true, ["photo"]);
  if (!perm.granted) return "denied";
  await MediaLibrary.Asset.create(uri);
  return "saved";
}

export function SaveQrButton({ tx }: { tx: CheckoutResponse }) {
  const [state, setState] = React.useState<SaveState>("idle");

  async function save() {
    setState("saving");
    let file: File;
    try {
      const dest = new File(Paths.cache, `vietqr-${tx.transaction_id}.png`);
      if (dest.exists) dest.delete();
      file = await File.downloadFileAsync(tx.qr_code_url, dest);
    } catch (err) {
      console.warn("Downloading the QR failed", err);
      setState("failed");
      return;
    }
    try {
      setState(await addToLibrary(file.uri));
    } catch (err) {
      // No way into the gallery: hand the picture to the share sheet instead,
      // where the user can save it, send it to themselves or to a bank app.
      console.warn("Saving the QR to the gallery failed, sharing it instead", err);
      try {
        await Sharing.shareAsync(file.uri, { mimeType: "image/png", dialogTitle: "Lưu hoặc gửi mã QR" });
        setState("shared");
      } catch (shareErr) {
        console.warn("Sharing the QR failed", shareErr);
        setState("failed");
      }
    }
  }

  return (
    <View style={{ alignSelf: "stretch", gap: space(2) }}>
      <Button
        title={state === "saved" ? "Đã lưu vào thư viện ảnh" : "Lưu mã QR vào thư viện ảnh"}
        icon={state === "saved" ? "checkmark-circle" : "download-outline"}
        variant={state === "saved" ? "success" : "outline"}
        onPress={save}
        loading={state === "saving"}
      />
      {state === "saved" ? (
        <Banner tone="success" text="Mở app ngân hàng, chọn Quét QR rồi chọn ảnh vừa lưu để chuyển khoản." />
      ) : null}
      {state === "shared" ? (
        <Banner
          tone="info"
          text="Nếu đã lưu ảnh, mở app ngân hàng, chọn Quét QR rồi chọn ảnh đó để chuyển khoản."
        />
      ) : null}
      {state === "denied" ? (
        <Banner tone="error" text="Bạn chưa cho phép lưu ảnh. Hãy bật quyền Ảnh cho ứng dụng trong Cài đặt." />
      ) : null}
      {state === "failed" ? <Banner tone="error" text="Không lưu được mã QR, vui lòng thử lại." /> : null}
    </View>
  );
}

// ---- Open a banking app with the transfer filled in ---------------------------

type BankApp = {
  appId: string;
  appName: string;
  appLogo: string;
  bankName: string;
  monthlyInstall: number;
  autofill: number;
};

// VietQR's public list of banking-app deeplinks (https://www.vietqr.io/deeplink).
const APPS_URL = `https://api.vietqr.io/v2/${Platform.OS === "ios" ? "ios" : "android"}-app-deeplinks`;

function useBankApps() {
  return useQuery({
    queryKey: ["vietqr-apps", Platform.OS],
    queryFn: async () => {
      const res = await fetch(APPS_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { apps: BankApp[] };
      // Apps that fill in the amount and content come first, then by reach.
      const sorted = [...body.apps].sort((a, b) => b.autofill - a.autofill || b.monthlyInstall - a.monthlyInstall);
      // The Android list carries MyVIB twice (vib and vib-2): keep one tile per name.
      const names = new Set<string>();
      return sorted.filter((a) => !names.has(a.appName) && names.add(a.appName));
    },
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}

function payLink(app: BankApp, tx: CheckoutResponse) {
  const p = new URLSearchParams({
    app: app.appId,
    ba: `${tx.bank_account_number}@${tx.bank_code.toLowerCase()}`,
    am: String(Math.round(Number(tx.amount))),
    tn: tx.transfer_content,
    url: API_BASE_URL,
  });
  return `https://dl.vietqr.io/pay?${p}`;
}

export function BankAppPicker({ tx }: { tx: CheckoutResponse }) {
  const apps = useBankApps();
  const [showAll, setShowAll] = React.useState(false);
  const [error, setError] = React.useState(false);

  // The list comes from a third party; without it the QR and copy rows remain.
  if (apps.isError || (apps.data && apps.data.length === 0)) return null;

  const list = apps.data ?? [];
  const shown = showAll ? list : list.slice(0, 8);

  async function open(app: BankApp) {
    setError(false);
    try {
      await Linking.openURL(payLink(app, tx));
    } catch {
      setError(true);
    }
  }

  return (
    <View style={{ alignSelf: "stretch", gap: space(3) }}>
      <Text style={ui.h3}>Hoặc mở app ngân hàng</Text>
      {apps.isLoading ? (
        <Text style={ui.muted}>Đang tải danh sách ngân hàng...</Text>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
          {shown.map((app) => (
            <Pressable
              key={app.appId}
              onPress={() => open(app)}
              accessibilityRole="button"
              accessibilityLabel={`Mở ${app.appName}`}
              style={({ pressed }) => ({
                width: "23%",
                flexGrow: 1,
                alignItems: "center",
                gap: space(1),
                paddingVertical: space(2),
                paddingHorizontal: space(1),
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: pressed ? colors.primarySoft : colors.surface,
              })}
            >
              <Image
                source={{ uri: app.appLogo }}
                contentFit="contain"
                style={{ width: 40, height: 40, borderRadius: radius.sm }}
              />
              <Text numberOfLines={2} style={[ui.muted, { fontSize: 11, lineHeight: 14, textAlign: "center" }]}>
                {app.appName}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {list.length > 8 ? (
        <Pressable onPress={() => setShowAll((v) => !v)} style={{ flexDirection: "row", alignSelf: "center", gap: space(1) }}>
          <Text style={{ fontFamily: fonts.bodyHeavy, color: colors.primary }}>
            {showAll ? "Thu gọn" : `Xem tất cả ${list.length} ngân hàng`}
          </Text>
          <Ionicons name={showAll ? "chevron-up" : "chevron-down"} size={18} color={colors.primary} />
        </Pressable>
      ) : null}
      {error ? <Banner tone="error" text="Không mở được ứng dụng ngân hàng, hãy dùng mã QR đã lưu." /> : null}
    </View>
  );
}
