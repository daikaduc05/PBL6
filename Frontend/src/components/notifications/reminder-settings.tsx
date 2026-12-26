"use client";

import * as React from "react";
import { AlarmClock, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";
import { useNotificationSettings, useUpdateNotificationSettings } from "@/hooks/use-notifications";
import { useToast } from "@/hooks/use-toast";
import { errorMessageFor } from "@/lib/error-messages";
import { ClientApiError } from "@/lib/api-client";
import type { UpdateNotificationSettings } from "@/types/api";

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = Array.from({ length: 60 }, (_, m) => m);

const pad = (n: number) => String(n).padStart(2, "0");

// Only ever used while a request is in flight, never as a stand-in for
// settings we failed to load — see the error branch below.
const DEFAULT_ENABLED = true;
const DEFAULT_HOUR = 20;
const DEFAULT_MINUTE = 0;

export function ReminderSettings() {
  const { data: settings, isLoading, isError, refetch } = useNotificationSettings();
  const update = useUpdateNotificationSettings();
  const toast = useToast();

  // A pending edit, held only while its request is in flight. Reading from
  // the server answer the rest of the time means no second copy of the truth
  // to fall out of step — an effect that copied the response into state used
  // to flash the previous values for a frame after each save.
  const [draft, setDraft] = React.useState<UpdateNotificationSettings | null>(null);

  const current = draft ?? settings;
  const enabled = current?.enable_daily_reminder ?? DEFAULT_ENABLED;
  const savedHour = current?.reminder_hour ?? DEFAULT_HOUR;
  const savedMinute = current?.reminder_minute ?? DEFAULT_MINUTE;

  // The time is saved with a button, not on every change: going from 07:30 to
  // 20:45 passes through 20:30, and saving that halfway value could fire
  // today's reminder at the wrong time.
  const [picked, setPicked] = React.useState<{ hour: number; minute: number } | null>(null);
  const hour = picked?.hour ?? savedHour;
  const minute = picked?.minute ?? savedMinute;
  const timeChanged = hour !== savedHour || minute !== savedMinute;

  async function save(next: UpdateNotificationSettings) {
    setDraft(next);
    try {
      await update.mutateAsync(next);
      setPicked(null);
      toast.success("Đã lưu cài đặt nhắc học.");
    } catch (err) {
      toast.error(err instanceof ClientApiError ? errorMessageFor(err.code) : "Đã có lỗi xảy ra.");
    } finally {
      // Either way the server answer takes over again: on success it already
      // holds `next`, on failure it still holds the old values — so the
      // screen never shows a setting that was not actually stored.
      setDraft(null);
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex justify-center py-8">
          <Spinner />
        </CardContent>
      </Card>
    );
  }

  // Never render defaults as if they were this user's settings: someone who
  // picked 07:00 would be shown 20:00 and reasonably believe that is what is
  // stored. Say the truth — we do not know yet — and offer a retry.
  if (isError || !settings) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
          <AlertCircle className="size-6 text-danger" aria-hidden />
          <p className="text-body-sm text-text-muted">
            Không tải được cài đặt nhắc học. Cài đặt hiện tại của bạn vẫn được giữ nguyên.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Thử lại
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-xl">
      <CardHeader>
        <div className="mb-2 flex size-12 -rotate-6 items-center justify-center rounded-md bg-secondary text-secondary-foreground clay-fill">
          <AlarmClock className="size-6" strokeWidth={2.25} aria-hidden />
        </div>
        <CardTitle className="text-h2">Nhắc học hằng ngày</CardTitle>
        <CardDescription>
          Nếu hôm đó bạn chưa học bài nào, hệ thống sẽ nhắc bạn vào giờ bạn chọn — qua thông báo và
          email.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="reminder-enabled" className="text-body">
            Bật nhắc học
          </Label>
          <Switch
            id="reminder-enabled"
            checked={enabled}
            disabled={update.isPending}
            onCheckedChange={(next) =>
              void save({
                enable_daily_reminder: next,
                reminder_hour: savedHour,
                reminder_minute: savedMinute,
              })
            }
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <span id="reminder-time-label" className="text-body font-bold text-text">
            Giờ nhắc
          </span>
          {/* Turning reminders off leaves the time visible but inert —
              clearer than hiding it, and the value is still there when the
              user switches back on. */}
          <div
            role="group"
            aria-labelledby="reminder-time-label"
            className="flex items-center gap-2"
          >
            <Select
              aria-label="Giờ"
              wrapperClassName="w-24"
              value={hour}
              disabled={!enabled || update.isPending}
              onChange={(e) => setPicked({ hour: Number(e.target.value), minute })}
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {pad(h)}
                </option>
              ))}
            </Select>
            <span aria-hidden>:</span>
            <Select
              aria-label="Phút"
              wrapperClassName="w-24"
              value={minute}
              disabled={!enabled || update.isPending}
              onChange={(e) => setPicked({ hour, minute: Number(e.target.value) })}
            >
              {MINUTES.map((m) => (
                <option key={m} value={m}>
                  {pad(m)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {enabled && timeChanged && (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={update.isPending}
              onClick={() => setPicked(null)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              disabled={update.isPending}
              onClick={() =>
                void save({
                  enable_daily_reminder: enabled,
                  reminder_hour: hour,
                  reminder_minute: minute,
                })
              }
            >
              Lưu giờ {pad(hour)}:{pad(minute)}
            </Button>
          </div>
        )}

        {update.isPending && (
          <p className="flex items-center gap-2 text-body-sm text-text-muted">
            <Spinner className="size-4" /> Đang lưu…
          </p>
        )}

        <p className="rounded-md bg-surface-2 px-4 py-3 text-body-sm text-text-muted">
          Cài đặt này chỉ áp dụng cho nhắc học. Thông báo thanh toán, hết hạn VIP và tài khoản luôn
          được gửi.
        </p>
      </CardContent>
    </Card>
  );
}
