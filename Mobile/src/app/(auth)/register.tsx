import * as React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { Plop, Shake } from "@/components/motion";
import { Banner, Button, Field, Page, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { space } from "@/lib/theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
  const { register } = useAuth();
  const [form, setForm] = React.useState({ full_name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = React.useState<Partial<Record<keyof typeof form, string>>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [shakes, setShakes] = React.useState(0);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    const e: typeof errors = {};
    if (!form.full_name.trim()) e.full_name = "Vui lòng nhập họ tên.";
    if (!EMAIL_RE.test(form.email.trim())) e.email = "Email không hợp lệ.";
    // Same bounds as the backend schema: bcrypt only uses the first 72 bytes.
    if (form.password.length < 8 || form.password.length > 72) e.password = "Mật khẩu từ 8 đến 72 ký tự.";
    if (form.confirm !== form.password) e.confirm = "Mật khẩu nhập lại không khớp.";
    setErrors(e);
    if (Object.keys(e).length) {
      setShakes((n) => n + 1);
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await register(form.full_name.trim(), form.email.trim(), form.password);
    } catch (err) {
      setFormError(errorMessage(err));
      setShakes((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
          <Plop>
            <Shake trigger={shakes} style={{ gap: space(4) }}>
              <Text style={ui.h1}>Tạo tài khoản</Text>
              <Text style={ui.muted}>Học tiếng Anh mỗi ngày, theo dõi tiến độ của bạn.</Text>
              {formError ? <Banner tone="error" text={formError} /> : null}
              <Field label="Họ và tên" value={form.full_name} onChangeText={set("full_name")} error={errors.full_name} />
              <Field
                label="Email"
                value={form.email}
                onChangeText={set("email")}
                autoCapitalize="none"
                keyboardType="email-address"
                error={errors.email}
              />
              <Field
                label="Mật khẩu"
                value={form.password}
                onChangeText={set("password")}
                secureTextEntry
                error={errors.password}
              />
              <Field
                label="Nhập lại mật khẩu"
                value={form.confirm}
                onChangeText={set("confirm")}
                secureTextEntry
                error={errors.confirm}
              />
              <Button title="Đăng ký" onPress={submit} loading={busy} />
            </Shake>
          </Plop>
        </ScrollView>
      </KeyboardAvoidingView>
    </Page>
  );
}
