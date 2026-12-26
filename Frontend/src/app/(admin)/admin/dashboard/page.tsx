"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  Crown,
  BookOpen,
  Clock,
  ArrowRight,
  ShieldCheck,
  FolderTree,
  UserCheck,
  CheckCircle2,
  FileEdit,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useAdminStats } from "@/hooks/use-admin-stats";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { LoadingState } from "@/components/ui/state";
import { cn } from "@/lib/utils";

interface StatTile {
  label: string;
  value: number;
  note: string;
  icon: LucideIcon;
  clay: string;
  iconColor: string;
}

interface Shortcut {
  href: string;
  title: string;
  note: string;
  icon: LucideIcon;
  clay: string;
  iconColor: string;
}

export default function AdminDashboardPage() {
  const { data: stats, isLoading } = useAdminStats();

  if (isLoading) {
    return <LoadingState label="Đang tổng hợp số liệu thống kê hệ thống..." />;
  }

  const lessons = stats?.lessons ?? {
    total: 0,
    published: 0,
    pending: 0,
    draft: 0,
    rejected: 0,
  };
  const students = stats?.students ?? { total: 0, vip: 0, locked: 0 };
  const categories = stats?.categories ?? { total: 0 };

  const publishedPercent = lessons.total
    ? Math.round((lessons.published / lessons.total) * 100)
    : 0;
  const pendingPercent = lessons.total ? Math.round((lessons.pending / lessons.total) * 100) : 0;

  const tiles: StatTile[] = [
    {
      label: "Tổng số học viên",
      value: students.total,
      note: students.locked > 0 ? `${students.locked} tài khoản bị khóa` : "Tất cả đang hoạt động",
      icon: Users,
      clay: "bg-primary",
      iconColor: "text-primary-foreground",
    },
    {
      label: "Học viên VIP",
      value: students.vip,
      note: students.total
        ? `${Math.round((students.vip / students.total) * 100)}% tổng số học viên`
        : "0%",
      icon: Crown,
      clay: "bg-secondary",
      iconColor: "text-secondary-foreground",
    },
    {
      label: "Bài học đã xuất bản",
      value: lessons.published,
      note: `Trên tổng số ${lessons.total} bài học`,
      icon: BookOpen,
      clay: "bg-clay-mint",
      iconColor: "text-text",
    },
    {
      label: "Chờ kiểm duyệt",
      value: lessons.pending,
      note: "Bài học cần phê duyệt",
      icon: Clock,
      clay: "bg-clay-tangerine",
      iconColor: "text-text",
    },
  ];

  const shortcuts: Shortcut[] = [
    {
      href: "/admin/moderation",
      title: "Hàng đợi kiểm duyệt bài học",
      note:
        lessons.pending > 0
          ? `Có ${lessons.pending} bài học đang chờ phê duyệt`
          : "Không có bài học nào đang chờ",
      icon: ShieldCheck,
      clay: "bg-primary",
      iconColor: "text-primary-foreground",
    },
    {
      href: "/admin/lessons",
      title: "Soạn thảo & Quản lý bài học",
      note: "Tạo mới, chỉnh sửa nội dung bài học bản nháp",
      icon: BookOpen,
      clay: "bg-clay-mint",
      iconColor: "text-text",
    },
    {
      href: "/admin/categories",
      title: "Quản lý danh mục bài học",
      note: `Tổng cộng ${categories.total} danh mục chủ đề`,
      icon: FolderTree,
      clay: "bg-clay-sky",
      iconColor: "text-text",
    },
    {
      href: "/admin/users",
      title: "Quản lý học viên & Biên tập viên",
      note: "Cấp VIP, khóa tài khoản, tạo biên tập viên mới",
      icon: UserCheck,
      clay: "bg-secondary",
      iconColor: "text-secondary-foreground",
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Bảng điều khiển quản trị"
        description="Tổng quan số liệu về học viên, bài học và kiểm duyệt."
      />

      {/* KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t, idx) => {
          const Icon = t.icon;
          return (
            <Card
              key={t.label}
              className="animate-plop p-5"
              style={{ "--i": idx } as React.CSSProperties}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-[17px] font-bold text-text-muted">{t.label}</p>
                <div
                  className={cn(
                    "flex size-12 shrink-0 -rotate-6 items-center justify-center rounded-md clay-fill",
                    t.clay,
                    t.iconColor,
                  )}
                >
                  <Icon className="size-6" strokeWidth={2.25} aria-hidden />
                </div>
              </div>
              <div className="tabular mt-2 font-display text-4xl font-extrabold text-text">
                {t.value}
              </div>
              <p className="mt-1 text-body-sm text-text-muted">{t.note}</p>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Content status */}
        <Card className="animate-plop" style={{ "--i": 4 } as React.CSSProperties}>
          <CardHeader>
            <CardTitle className="text-h3">Trạng thái nội dung bài học</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <ProgressRow
              icon={<CheckCircle2 className="size-5 text-success" strokeWidth={2.5} aria-hidden />}
              label="Đã xuất bản"
              value={`${lessons.published} bài (${publishedPercent}%)`}
              percent={publishedPercent}
              fill="bg-clay-mint"
            />
            <ProgressRow
              icon={<Clock className="size-5 text-warning" strokeWidth={2.5} aria-hidden />}
              label="Đang chờ duyệt"
              value={`${lessons.pending} bài (${pendingPercent}%)`}
              percent={pendingPercent}
              fill="bg-clay-tangerine"
            />

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-md bg-surface-2 p-4">
                <div className="mb-1 flex items-center gap-1.5 text-body-sm font-bold text-text-muted">
                  <FileEdit className="size-4" aria-hidden /> Bản nháp
                </div>
                <div className="tabular font-display text-2xl font-extrabold text-text">
                  {lessons.draft} bài
                </div>
              </div>
              <div className="rounded-md bg-danger/10 p-4">
                <div className="mb-1 flex items-center gap-1.5 text-body-sm font-bold text-danger">
                  <XCircle className="size-4" aria-hidden /> Bị từ chối
                </div>
                <div className="tabular font-display text-2xl font-extrabold text-danger">
                  {lessons.rejected} bài
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Shortcuts */}
        <Card className="animate-plop" style={{ "--i": 5 } as React.CSSProperties}>
          <CardHeader>
            <CardTitle className="text-h3">Lối tắt tác vụ quản trị</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {shortcuts.map((s) => {
              const Icon = s.icon;
              return (
                <Link
                  key={s.href}
                  href={s.href}
                  className="clay-press group flex items-center justify-between gap-3 rounded-md border-2 border-surface-2 p-3.5 hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-md clay-fill",
                        s.clay,
                        s.iconColor,
                      )}
                    >
                      <Icon className="size-5" strokeWidth={2.25} aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-[17px] font-bold text-text group-hover:text-primary">
                        {s.title}
                      </div>
                      <div className="text-body-sm text-text-muted">{s.note}</div>
                    </div>
                  </div>
                  <ArrowRight
                    className="size-5 shrink-0 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-primary"
                    aria-hidden
                  />
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ProgressRow({
  icon,
  label,
  value,
  percent,
  fill,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  percent: number;
  fill: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between gap-3 text-body">
        <span className="flex items-center gap-2 font-bold text-text">
          {icon} {label}
        </span>
        <span className="tabular font-bold text-text">{value}</span>
      </div>
      <div
        className="h-4 w-full overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn("h-full rounded-full clay-fill transition-[width] duration-700", fill)}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
