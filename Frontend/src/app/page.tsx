import Link from "next/link";
import { ArrowRight, BookOpen, Crown, History, UserRound, type LucideIcon } from "lucide-react";
import { getSession, type SessionUser } from "@/lib/session";
import { accountApi, contentApi } from "@/lib/backend-client";
import { Header } from "@/components/layout/header";
import { Landing } from "@/components/landing/landing";
import { VipBadge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { UserProfile } from "@/types/api";
import type { CategoryTreeResponse, LessonListResponse } from "@/types/content";

// Public home page: a visitor with no account lands here and can look around
// before deciding to sign up, so this route is deliberately NOT in the (app)
// group (whose layout redirects to /login). It renders its own Header because
// of that, and the Header shows login/register instead of the account area
// when there is no session.
/** The profile is a nice-to-have here (a name and a VIP badge), not what the
 * page is for. Unlike /profile this route has no middleware in front of it
 * and must render for anyone, so a failing account service degrades the
 * greeting instead of taking the front door down with it. */
async function loadProfile(session: SessionUser | null): Promise<UserProfile | null> {
  if (!session) return null;
  try {
    return await accountApi.get<UserProfile>("/users/me", { user: session });
  } catch (err) {
    console.error("home: could not load profile, rendering signed-out view", err);
    return null;
  }
}

/** Real lessons and topics for the landing. Same rule as the profile: if
 * the content service is down the landing still renders, just without the
 * lesson belt and counts. */
async function loadShowcase() {
  const [lessons, categories] = await Promise.all([
    contentApi.get<LessonListResponse>("/lessons?page=1&size=12").catch((err) => {
      console.error("home: could not load lessons", err);
      return null;
    }),
    contentApi.get<CategoryTreeResponse[]>("/categories").catch((err) => {
      console.error("home: could not load categories", err);
      return [] as CategoryTreeResponse[];
    }),
  ]);
  return { lessons: lessons?.items ?? [], lessonTotal: lessons?.total ?? 0, categories };
}

function Shortcut({
  href,
  icon: Icon,
  title,
  text,
  tone,
  index,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  text: string;
  tone: string;
  index: number;
}) {
  return (
    <Link
      href={href}
      style={{ "--i": index } as React.CSSProperties}
      className="animate-plop clay-press group flex flex-col gap-5 rounded-xl bg-surface p-6 shadow-sm hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40"
    >
      <span
        className={cn(
          "flex size-16 -rotate-6 items-center justify-center rounded-lg clay-fill transition-transform duration-300 ease-[var(--ease-spring)] group-hover:rotate-6",
          tone,
        )}
      >
        <Icon className="size-8" strokeWidth={2.25} aria-hidden />
      </span>
      <span className="space-y-1">
        <span className="block text-h3 text-text group-hover:text-primary">{title}</span>
        <span className="block text-body text-text-muted">{text}</span>
      </span>
      <span className="mt-auto inline-flex items-center gap-2 font-display text-[17px] font-bold text-primary">
        Mở
        <ArrowRight
          className="size-5 transition-transform group-hover:translate-x-1"
          strokeWidth={2.75}
          aria-hidden
        />
      </span>
    </Link>
  );
}

export default async function HomePage() {
  const session = await getSession();
  const profile = await loadProfile(session);

  if (!profile) {
    const showcase = await loadShowcase();
    return (
      <div className="min-h-svh">
        <Header />
        <main>
          <Landing {...showcase} />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-svh">
      <Header user={{ fullName: profile.full_name, isVip: profile.is_vip, role: profile.role }} />

      <main className="mx-auto max-w-6xl space-y-10 px-4 pb-28 pt-8 sm:px-6 lg:pb-16">
        <section className="animate-rise-in space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-h1 text-text">Chào {profile.full_name}!</h1>
            {profile.is_vip && <VipBadge />}
          </div>
          <p className="text-body-lg text-text-muted">
            Hôm nay học gì tiếp? Mỗi ngày một chút là cách chắc nhất để tiến bộ.
          </p>
        </section>

        <section aria-label="Lối tắt" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Shortcut
            index={0}
            href="/categories"
            icon={BookOpen}
            title="Học bài"
            text="Kho bài từ vựng và ngữ pháp theo chủ đề, kèm trắc nghiệm."
            tone="bg-primary text-primary-foreground"
          />
          <Shortcut
            index={1}
            href="/history"
            icon={History}
            title="Tiến độ"
            text="Xem lại điểm các bài quiz đã làm."
            tone="bg-clay-mint text-text"
          />
          {profile.is_vip ? (
            <Shortcut
              index={2}
              href="/profile"
              icon={UserRound}
              title="Hồ sơ của bạn"
              text="Cập nhật họ tên, đổi mật khẩu, xem hạn VIP."
              tone="bg-clay-sky text-text"
            />
          ) : (
            <Shortcut
              index={2}
              href="/checkout"
              icon={Crown}
              title="Nâng cấp VIP"
              text="Mở khoá toàn bộ bài học VIP."
              tone="bg-secondary text-secondary-foreground"
            />
          )}
        </section>
      </main>
    </div>
  );
}
