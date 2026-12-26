import { Link } from "expo-router";
import * as React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Float, Plop, RiseIn, Shake } from "@/components/motion";
import { Banner, Button, Card, Field, Logo, Page, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { colors, fonts, radius, shadow, space } from "@/lib/theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [errors, setErrors] = React.useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  // Bumped on every refused attempt: the form shakes, as on the web.
  const [shakes, setShakes] = React.useState(0);

  async function submit() {
    const e: typeof errors = {};
    if (!EMAIL_RE.test(email.trim())) e.email = "Email không hợp lệ.";
    if (!password) e.password = "Vui lòng nhập mật khẩu.";
    setErrors(e);
    if (Object.keys(e).length) {
      setShakes((n) => n + 1);
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setFormError(errorMessage(err));
      setShakes((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={[ui.content, { flexGrow: 1, justifyContent: "center" }]}
            keyboardShouldPersistTaps="handled"
          >
            {/* The web's violet welcome sheet, with paper cut-outs of the app's pieces. */}
            <RiseIn style={[s.hero, shadow.primary]}>
              {/* The cut-outs bob slowly, out of step (animate-float). */}
              <Float
                rotate={12}
                style={[s.piece, { right: 22, top: 18, width: 58, height: 58, backgroundColor: colors.secondary }]}
              />
              <Float
                delay={1200}
                style={[
                  s.piece,
                  { right: 92, top: 62, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.mint },
                ]}
              />
              <View
                style={[
                  s.piece,
                  {
                    left: -26,
                    bottom: -30,
                    width: 120,
                    height: 120,
                    borderRadius: 60,
                    backgroundColor: colors.primaryHover,
                  },
                ]}
              />
              <View style={[s.logoTile, shadow.sm]}>
                <Logo compact />
              </View>
              <Text style={[ui.h1, { color: colors.primaryForeground }]}>Học tiếng Anh, mỗi ngày một chút.</Text>
              <Text style={[ui.body, { color: "rgba(255,255,255,0.85)" }]}>
                Bài học theo chủ đề TOEIC, IELTS, giao tiếp, kèm trắc nghiệm chấm điểm ngay.
              </Text>
            </RiseIn>

            <Plop index={1}>
              <Shake trigger={shakes}>
                <Card style={{ gap: space(4), padding: space(5) }}>
                  <View style={{ gap: space(1) }}>
                    <Text style={ui.h2}>Đăng nhập</Text>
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
                  <Link href="/forgot-password" style={s.link}>
                    Quên mật khẩu?
                  </Link>
                  <Button title="Đăng nhập" size="lg" onPress={submit} loading={busy} />
                  <Text style={[ui.muted, { textAlign: "center" }]}>
                    Chưa có tài khoản?{" "}
                    <Link href="/register" style={s.link}>
                      Đăng ký
                    </Link>
                  </Text>
                </Card>
              </Shake>
            </Plop>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Page>
  );
}

const s = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    padding: space(5),
    paddingTop: space(4),
    gap: space(3),
    backgroundColor: colors.primary,
    overflow: "hidden",
  },
  piece: { position: "absolute", borderRadius: radius.lg },
  logoTile: {
    alignSelf: "flex-start",
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    paddingVertical: space(2),
    paddingHorizontal: space(3),
    marginBottom: space(2),
  },
  link: { color: colors.primary, fontFamily: fonts.bodyHeavy, fontSize: 15 },
});
