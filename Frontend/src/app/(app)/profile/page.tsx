"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Crown, KeyRound, Save, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label, FieldError } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/state";
import { useProfile, useUpdateProfile, useChangePassword } from "@/hooks/use-profile";
import { useToast } from "@/hooks/use-toast";
import { errorMessageFor } from "@/lib/error-messages";
import { formatDate, cn } from "@/lib/utils";
import { ClientApiError } from "@/lib/api-client";

const profileSchema = z.object({ full_name: z.string().min(1, "Vui lòng nhập họ tên.").max(200) });
type ProfileValues = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    current_password: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại."),
    new_password: z.string().min(8, "Mật khẩu mới phải có ít nhất 8 ký tự.").max(72),
    confirm_password: z.string(),
  })
  .refine((v) => v.new_password === v.confirm_password, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirm_password"],
  });
type PasswordValues = z.infer<typeof passwordSchema>;

export default function ProfilePage() {
  const { data: profile, isLoading } = useProfile();
  const toast = useToast();

  const updateProfile = useUpdateProfile();
  const profileForm = useForm<ProfileValues>({ resolver: zodResolver(profileSchema) });

  React.useEffect(() => {
    if (profile) profileForm.reset({ full_name: profile.full_name });
  }, [profile, profileForm]);

  async function onSaveProfile(values: ProfileValues) {
    try {
      await updateProfile.mutateAsync(values.full_name);
      toast.success("Đã cập nhật thông tin cá nhân.");
    } catch (err) {
      toast.error(err instanceof ClientApiError ? errorMessageFor(err.code) : "Đã có lỗi xảy ra.");
    }
  }

  const changePassword = useChangePassword();
  const passwordForm = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema) });

  async function onChangePassword(values: PasswordValues) {
    try {
      await changePassword.mutateAsync(values);
      toast.success("Đã đổi mật khẩu.");
      passwordForm.reset({ current_password: "", new_password: "", confirm_password: "" });
    } catch (err) {
      toast.error(err instanceof ClientApiError ? errorMessageFor(err.code) : "Đã có lỗi xảy ra.");
    }
  }

  if (isLoading || !profile) {
    return <LoadingState label="Đang tải hồ sơ..." />;
  }

  const initials =
    profile.full_name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .slice(-2)
      .join("")
      .toUpperCase() || "?";

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      {/* Identity piece */}
      <section
        aria-label="Hồ sơ"
        className="animate-plop relative overflow-hidden rounded-xl bg-primary p-6 text-primary-foreground shadow-primary sm:p-8"
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-10 -top-12 size-44 rounded-full bg-white/10"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="flex size-24 shrink-0 -rotate-6 items-center justify-center rounded-xl bg-secondary font-display text-4xl font-extrabold text-secondary-foreground clay-fill">
            {initials}
          </span>
          <div className="min-w-0 space-y-2">
            <h1 className="text-h1 break-words">{profile.full_name}</h1>
            <p className="text-body text-primary-foreground/80">{profile.email}</p>
          </div>
        </div>
      </section>

      {/* Membership */}
      <section
        aria-label="Gói thành viên"
        className={cn(
          "flex flex-col gap-4 rounded-xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6",
          profile.is_vip
            ? "bg-gradient-to-b from-secondary-soft to-secondary text-secondary-foreground clay-fill"
            : "bg-surface shadow-sm",
        )}
      >
        <div className="flex items-center gap-4">
          <span
            className={cn(
              "flex size-14 shrink-0 items-center justify-center rounded-lg",
              profile.is_vip ? "bg-surface shadow-sm" : "bg-surface-2",
            )}
          >
            {profile.is_vip ? (
              <Crown className="size-8 fill-secondary text-warning" strokeWidth={2} aria-hidden />
            ) : (
              <Sparkles className="size-7 text-primary" strokeWidth={2.25} aria-hidden />
            )}
          </span>
          <div>
            <p className="text-h3">{profile.is_vip ? "Thành viên VIP" : "Thành viên thường"}</p>
            <p className={cn("text-body", profile.is_vip ? "opacity-80" : "text-text-muted")}>
              {profile.is_vip && profile.vip_expired_at
                ? `Hết hạn ngày ${formatDate(profile.vip_expired_at)}`
                : "Nâng cấp để mở khoá toàn bộ bài học VIP."}
            </p>
          </div>
        </div>
        <Button asChild variant={profile.is_vip ? "primary" : "secondary"} className="shrink-0">
          <Link href="/checkout">
            <Crown className="size-5" strokeWidth={2.5} aria-hidden />
            {profile.is_vip ? "Gia hạn VIP" : "Nâng cấp VIP"}
          </Link>
        </Button>
      </section>

      <Card className="rounded-xl">
        <CardHeader>
          <CardTitle className="text-h2">Thông tin cơ bản</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-5" noValidate>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={profile.email} disabled className="mt-2" />
            </div>
            <div>
              <Label htmlFor="full_name">Họ tên</Label>
              <Input
                id="full_name"
                autoComplete="name"
                error={!!profileForm.formState.errors.full_name}
                className="mt-2"
                {...profileForm.register("full_name")}
              />
              <FieldError>{profileForm.formState.errors.full_name?.message}</FieldError>
            </div>
            <Button type="submit" loading={profileForm.formState.isSubmitting}>
              <Save className="size-5" strokeWidth={2.5} aria-hidden />
              Lưu thay đổi
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-xl">
        <CardHeader>
          <CardTitle className="text-h2">Đổi mật khẩu</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={passwordForm.handleSubmit(onChangePassword)}
            className="space-y-5"
            noValidate
          >
            <div>
              <Label htmlFor="current_password">Mật khẩu hiện tại</Label>
              <Input
                id="current_password"
                type="password"
                autoComplete="current-password"
                error={!!passwordForm.formState.errors.current_password}
                className="mt-2"
                {...passwordForm.register("current_password")}
              />
              <FieldError>{passwordForm.formState.errors.current_password?.message}</FieldError>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="new_password">Mật khẩu mới</Label>
                <Input
                  id="new_password"
                  type="password"
                  autoComplete="new-password"
                  error={!!passwordForm.formState.errors.new_password}
                  className="mt-2"
                  {...passwordForm.register("new_password")}
                />
                <FieldError>{passwordForm.formState.errors.new_password?.message}</FieldError>
              </div>
              <div>
                <Label htmlFor="confirm_password">Nhập lại mật khẩu mới</Label>
                <Input
                  id="confirm_password"
                  type="password"
                  autoComplete="new-password"
                  error={!!passwordForm.formState.errors.confirm_password}
                  className="mt-2"
                  {...passwordForm.register("confirm_password")}
                />
                <FieldError>{passwordForm.formState.errors.confirm_password?.message}</FieldError>
              </div>
            </div>
            <Button type="submit" variant="outline" loading={passwordForm.formState.isSubmitting}>
              <KeyRound className="size-5" strokeWidth={2.5} aria-hidden />
              Đổi mật khẩu
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
