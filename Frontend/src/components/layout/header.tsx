"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bookmark,
  BookOpen,
  GraduationCap,
  ChevronDown,
  Crown,
  History,
  LogOut,
  Route,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { VipBadge } from "@/components/ui/badge";
import { Logo } from "@/components/layout/logo";
import { NotificationBell } from "@/components/layout/notification-bell";
import { cn } from "@/lib/utils";

export interface HeaderUser {
  fullName: string;
  isVip: boolean;
  role?: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

function isActivePath(pathname: string, href: string) {
  if (href.startsWith("/admin")) {
    return pathname.startsWith("/admin") || pathname.startsWith("/moderation");
  }
  if (href === "/categories") {
    // A lesson or its quiz is still "inside" the lesson library.
    return (
      pathname.startsWith("/categories") ||
      pathname.startsWith("/lessons") ||
      pathname.startsWith("/quiz")
    );
  }
  return pathname.startsWith(href);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? "";
  const first = parts.length > 1 ? (parts[0] ?? "") : "";
  return ((first[0] ?? "") + (last[0] ?? "")).toUpperCase() || "?";
}

export function Header({
  user,
}: {
  /** Omitted for a signed-out visitor. The home page is public, so the same
   * header has to work with no account behind it — one object rather than
   * several optional fields, so "signed in" can't be half-true. */
  user?: HeaderUser;
}) {
  const router = useRouter();
  const pathname = usePathname();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const isAdminOrEditor = user?.role === "ADMIN" || user?.role === "EDITOR";

  const navLinks: NavItem[] = [
    { href: "/courses", label: "Khóa học", icon: GraduationCap },
    { href: "/roadmap", label: "Lộ trình", icon: Route },
    { href: "/categories", label: "Bài học", icon: BookOpen },
    { href: "/favorites", label: "Yêu thích", icon: Bookmark },
    { href: "/history", label: "Tiến độ", icon: History },
    ...(isAdminOrEditor
      ? [{ href: "/admin/dashboard", label: "Quản trị", icon: ShieldCheck }]
      : []),
  ];

  // Phones and tablets get the same destinations as a bottom tab bar —
  // the top bar has no room for them, and the thumb reaches the bottom.
  const tabLinks: NavItem[] = [
    // No room for a sixth: saved lessons are in the account menu there.
    ...navLinks.filter((l) => l.href !== "/favorites").slice(0, 3),
    { href: "/profile", label: "Hồ sơ", icon: User },
    ...navLinks.slice(4),
  ];

  return (
    <>
      {/* Full-bleed violet bar; it gains a soft paper shadow once the page
          scrolls under it (header-lift, globals.css). */}
      <header className="header-lift paper-cut-b sticky top-0 z-[var(--z-sticky)] bg-primary text-primary-foreground">
        <div className="mx-auto max-w-6xl">
          <div className="flex h-16 items-center justify-between gap-4 px-3 sm:h-[72px] sm:px-5">
            <div className="flex min-w-0 items-center gap-4 xl:gap-6">
              <Link
                href={user ? "/categories" : "/"}
                className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {/* Signed in, 1024–1279px: the nav needs the wordmark's room.
                    Staff have one more link, so for them on every desktop. */}
                <Logo
                  compact
                  onShell
                  wordmarkFromSm
                  className={
                    isAdminOrEditor
                      ? "lg:[&>span:last-child]:sr-only"
                      : user && "lg:max-xl:[&>span:last-child]:sr-only"
                  }
                />
              </Link>
              {user && (
                <nav
                  aria-label="Điều hướng chính"
                  className="hidden min-w-0 items-center gap-1 lg:flex"
                >
                  {navLinks.map((item) => {
                    const Icon = item.icon;
                    const active = isActivePath(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "clay-press flex h-11 items-center gap-2 whitespace-nowrap rounded-md px-3 font-display text-[17px] font-bold",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                          active
                            ? "bg-surface text-primary shadow-sm"
                            : "text-primary-foreground/80 hover:bg-white/15 hover:text-primary-foreground",
                        )}
                      >
                        <Icon className="size-5" strokeWidth={2.25} aria-hidden />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              )}
            </div>

            {user ? (
              <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                {user.isVip ? (
                  <VipBadge />
                ) : (
                  <Button
                    asChild
                    variant="secondary"
                    size="sm"
                    className="hidden px-3 sm:inline-flex xl:px-4"
                  >
                    <Link href="/checkout" aria-label="Gói VIP">
                      <Crown className="size-4" strokeWidth={2.5} aria-hidden />
                      <span className="lg:hidden xl:inline">Gói VIP</span>
                    </Link>
                  </Button>
                )}
                <NotificationBell />
                <AccountMenu user={user} onLogout={handleLogout} />
              </div>
            ) : (
              // No bell here on purpose: with no account there is nothing to
              // notify, and a bell that always reads zero is just noise.
              <div className="flex items-center gap-2">
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
                >
                  <Link href="/login">Đăng nhập</Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="border-transparent text-primary"
                >
                  <Link href="/register">Đăng ký</Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      {user && (
        <nav
          aria-label="Điều hướng chính"
          className="fixed inset-x-2 bottom-2 z-[var(--z-sticky)] mb-[env(safe-area-inset-bottom)] rounded-lg bg-surface shadow-lg lg:hidden"
        >
          <ul className="mx-auto flex max-w-lg items-stretch justify-around p-1.5">
            {tabLinks.map((item) => {
              const Icon = item.icon;
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href} className="flex-1">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-14 flex-col items-center justify-center gap-1 rounded-md font-display text-[12px] font-bold leading-none transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      active ? "text-primary" : "text-text-muted hover:text-text",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-10 sm:w-14 items-center justify-center rounded-full transition-[background-color,transform] duration-300 ease-[var(--ease-spring)]",
                        active && "scale-110 bg-primary text-primary-foreground clay-fill",
                      )}
                    >
                      <Icon className="size-5" strokeWidth={2.25} aria-hidden />
                    </span>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}

function AccountMenu({ user, onLogout }: { user: HeaderUser; onLogout: () => void }) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const menuId = React.useId();
  const pathname = usePathname();

  React.useEffect(() => setOpen(false), [pathname]);

  React.useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const roleLabel =
    user.role === "ADMIN" ? "Quản trị viên" : user.role === "EDITOR" ? "Biên tập viên" : "Học viên";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Tài khoản"
        className="clay-press flex h-11 items-center gap-2 rounded-full p-1 pr-1 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:pr-2.5"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-secondary font-display text-[15px] font-extrabold text-secondary-foreground clay-fill">
          {initials(user.fullName)}
        </span>
        <ChevronDown
          className={cn(
            "hidden size-4 text-primary-foreground/80 transition-transform duration-200 sm:block",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          className="animate-rise-in absolute right-0 top-full z-[var(--z-dropdown)] mt-3 w-64 origin-top-right rounded-lg bg-surface p-2 text-text shadow-lg"
        >
          <div className="px-3 py-2.5">
            <p className="truncate font-display text-lg font-bold text-text">{user.fullName}</p>
            <p className="text-caption text-text-muted">{roleLabel}</p>
          </div>
          <div className="my-1 h-px bg-border" />
          <Link
            role="menuitem"
            href="/profile"
            className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-body text-text transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
          >
            <User className="size-4 text-text-muted" aria-hidden />
            Hồ sơ của bạn
          </Link>
          <Link
            role="menuitem"
            href="/favorites"
            className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-body text-text transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none lg:hidden"
          >
            <Bookmark className="size-4 text-text-muted" aria-hidden />
            Bài yêu thích
          </Link>
          {!user.isVip && (
            <Link
              role="menuitem"
              href="/checkout"
              className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-body text-text transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none sm:hidden"
            >
              <Crown className="size-4 text-secondary" aria-hidden />
              Nâng cấp VIP
            </Link>
          )}
          <button
            role="menuitem"
            type="button"
            onClick={onLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-body text-danger transition-colors hover:bg-danger/5 focus-visible:bg-danger/5 focus-visible:outline-none"
          >
            <LogOut className="size-4" aria-hidden />
            Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}
