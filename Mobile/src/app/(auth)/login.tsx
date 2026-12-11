import { Link } from "expo-router";
import * as React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Banner, Button, Field, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { colors, space } from "@/lib/theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [errors, setErrors] = React.useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    const e: typeof errors = {};
    if (!EMAIL_RE.test(email.trim())) e.email = "Email không hợp lệ.";
    if (!password) e.password = "Vui lòng nhập mật khẩu.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setFormError(null);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[ui.content, { flexGrow: 1, justifyContent: "center" }]} keyboardShouldPersistTaps="handled">
          <View style={{ gap: space(2), marginBottom: space(4) }}>
            <Text style={[ui.h1, { color: colors.primary }]}>English Self-Study</Text>
            <Text style={ui.muted}>Đăng nhập để tiếp tục lộ trình học của bạn.</Text>
          </View>
          {formError ? <Banner tone="error" text={formError} /> : null}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            placeholder="ban@vidu.com"
            error={errors.email}
          />
          <Field
            label="Mật khẩu"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            placeholder="••••••••"
            error={errors.password}
            onSubmitEditing={submit}
          />
          <Button title="Đăng nhập" onPress={submit} loading={busy} />
          <Link href="/forgot-password" style={{ color: colors.primary, textAlign: "center", fontSize: 14 }}>
            Quên mật khẩu?
          </Link>
          <Text style={[ui.muted, { textAlign: "center" }]}>
            Chưa có tài khoản?{" "}
            <Link href="/register" style={{ color: colors.primary, fontWeight: "600" }}>
              Đăng ký
            </Link>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
