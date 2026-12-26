"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ShieldCheck,
  BookOpen,
  FolderTree,
  Users,
  ScrollText,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function AdminNav({ role }: { role: string }) {
  const pathname = usePathname();
  const isAdmin = role.toUpperCase() === "ADMIN";

  const tabs = [
    { href: "/admin/dashboard", label: "Tổng quan", icon: LayoutDashboard },
    { href: "/admin/moderation", label: "Kiểm duyệt", icon: ShieldCheck },
    { href: "/admin/lessons", label: "Bài học", icon: BookOpen },
    { href: "/admin/categories", label: "Danh mục", icon: FolderTree },
    ...(isAdmin
      ? [
          { href: "/admin/users", label: "Người dùng", icon: Users },
          { href: "/admin/audit-logs", label: "Nhật ký", icon: ScrollText },
        ]
      : []),
  ];

  return (
    <nav
      aria-label="Khu quản trị"
      className="-mx-4 mb-8 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] sm:mx-0 sm:px-0 sm:[mask-image:none]"
    >
      <ul className="flex gap-2.5 py-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            pathname === tab.href ||
            (tab.href !== "/admin/dashboard" && pathname.startsWith(tab.href));

          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "clay-press flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 font-display text-[16px] font-bold",
                  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30",
                  isActive
                    ? "bg-primary text-primary-foreground clay-fill"
                    : "bg-surface text-text shadow-sm hover:text-primary",
                )}
              >
                <Icon className="size-5" strokeWidth={2.25} aria-hidden />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
