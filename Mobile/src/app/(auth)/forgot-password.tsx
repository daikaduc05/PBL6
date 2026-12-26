import * as React from "react";
import { ScrollView, Text } from "react-native";
import { Plop, Shake } from "@/components/motion";
import { Banner, Button, Field, Page, styles as ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { space } from "@/lib/theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [shakes, setShakes] = React.useState(0);

  async function submit() {
    if (!EMAIL_RE.test(email.trim())) {
      setShakes((n) => n + 1);
      return setError("Email không hợp lệ.");
    }
    setError(undefined);
    setBusy(true);
    setFormError(null);
    try {
      await api.post("/api/auth/forgot-password", { email: email.trim() });
      setSent(true);
    } catch (err) {
      setFormError(errorMessage(err));
      setShakes((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Plop>
          <Shake trigger={shakes} style={{ gap: space(4) }}>
            <Text style={ui.h1}>Quên mật khẩu</Text>
            <Text style={ui.muted}>Nhập email đã đăng ký, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.</Text>
            {sent ? (
              <Banner
                tone="success"
                text="Nếu email tồn tại trong hệ thống, bạn sẽ nhận được thư trong vài phút. Mở liên kết trong thư để đặt mật khẩu mới, sau đó quay lại ứng dụng để đăng nhập."
              />
            ) : null}
            {formError ? <Banner tone="error" text={formError} /> : null}
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              error={error}
            />
            <Button title="Gửi liên kết" onPress={submit} loading={busy} />
          </Shake>
        </Plop>
      </ScrollView>
    </Page>
  );
}
