"use client";

import * as React from "react";
import Link from "next/link";
import { Crown, Check, ArrowRight, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface VipGateProps {
  isVip: boolean;
  children: React.ReactNode;
  title?: string;
  description?: string;
  className?: string;
}

export function VipGate({
  isVip,
  children,
  title = "Nội dung dành riêng cho thành viên VIP",
  description = "Bài học này chứa kiến thức nâng cao và tài liệu chuyên sâu dành cho học viên đăng ký gói VIP.",
  className,
}: VipGateProps) {
  if (isVip) {
    return <>{children}</>;
  }

  const vipPerks = [
    "Mở khoá toàn bộ bài học nâng cao & phân tích ngữ pháp chuyên sâu",
    "Trọn bộ bài kiểm tra trắc nghiệm có giải thích đáp án chi tiết",
    "Tải và luyện nghe không giới hạn audio phát âm chuẩn bản xứ",
    "Ưu tiên nhận gợi ý bài học thông minh theo năng lực cá nhân",
  ];

  // The reward colour owns this whole piece: a big sunshine-yellow slab
  // with a crown that bobs, so "VIP" is unmistakable at a glance.
  return (
    <section
      className={cn(
        "animate-plop relative overflow-hidden rounded-xl bg-gradient-to-b from-secondary-soft to-secondary p-6 text-secondary-foreground clay-fill sm:p-10",
        className,
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -left-12 -top-12 size-40 rounded-full bg-white/30"
      />
      <div className="relative flex flex-col items-center gap-6 text-center">
        <div className="relative">
          <div className="animate-float flex size-24 items-center justify-center rounded-xl bg-surface text-secondary shadow-md [--r:-8deg]">
            <Crown className="size-14 fill-secondary text-warning" strokeWidth={2} aria-hidden />
          </div>
          <div className="absolute -bottom-2 -right-2 flex size-10 items-center justify-center rounded-full bg-text text-surface shadow-sm">
            <Lock className="size-5" strokeWidth={2.5} aria-hidden />
          </div>
        </div>

        <div className="max-w-lg space-y-2">
          <h2 className="text-h2">{title}</h2>
          <p className="text-body text-secondary-foreground/80">{description}</p>
        </div>

        <ul className="w-full max-w-lg space-y-2.5 rounded-lg bg-surface/85 p-5 text-left text-body text-text shadow-sm">
          {vipPerks.map((perk) => (
            <li key={perk} className="flex items-start gap-3">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground">
                <Check className="size-4" strokeWidth={3} aria-hidden />
              </span>
              <span>{perk}</span>
            </li>
          ))}
        </ul>

        <div className="space-y-2">
          <Button asChild size="lg" className="px-8">
            <Link href="/checkout">
              <Crown className="size-5" strokeWidth={2.5} aria-hidden />
              Nâng cấp VIP ngay
              <ArrowRight className="size-5" strokeWidth={2.75} aria-hidden />
            </Link>
          </Button>
          <p className="text-body-sm font-bold text-secondary-foreground/75">
            Kích hoạt tức thì · Học mọi lúc mọi nơi
          </p>
        </div>
      </div>
    </section>
  );
}
