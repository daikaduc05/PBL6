import { router } from "expo-router";
import * as React from "react";
import { ScrollView } from "react-native";
import { Banner, Button, Field, Page, styles as ui } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useChangePassword } from "@/lib/queries";

export default function ChangePasswordScreen() {
  const change = useChangePassword();
  const [f, setF] = React.useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = React.useState<Partial<Record<keyof typeof f, string>>>({});
  const [msg, setMsg] = React.useState<{ tone: "error" | "success"; text: string } | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function submit() {
    const e: typeof errors = {};
    if (!f.current) e.current = "Vui lòng nhập mật khẩu hiện tại.";
    if (f.next.length < 8 || f.next.length > 72) e.next = "Mật khẩu mới từ 8 đến 72 ký tự.";
    if (f.confirm !== f.next) e.confirm = "Mật khẩu nhập lại không khớp.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setMsg(null);
    try {
      await change.mutateAsync({ current_password: f.current, new_password: f.next });
      setMsg({ tone: "success", text: "Đổi mật khẩu thành công." });
      setTimeout(() => router.back(), 1200);
    } catch (err) {
      setMsg({ tone: "error", text: errorMessage(err) });
    }
  }

  return (
    <Page>
      <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        {msg ? <Banner tone={msg.tone} text={msg.text} /> : null}
        <Field
          label="Mật khẩu hiện tại"
          value={f.current}
          onChangeText={set("current")}
          secureTextEntry
          error={errors.current}
        />
        <Field label="Mật khẩu mới" value={f.next} onChangeText={set("next")} secureTextEntry error={errors.next} />
        <Field
          label="Nhập lại mật khẩu mới"
          value={f.confirm}
          onChangeText={set("confirm")}
          secureTextEntry
          error={errors.confirm}
        />
        <Button title="Đổi mật khẩu" onPress={submit} loading={change.isPending} />
      </ScrollView>
    </Page>
  );
}
