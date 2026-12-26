import Link from "next/link";
import { BookOpen, Puzzle, Trophy } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { PaperEdge } from "@/components/ui/paper-edge";

// Two-part paper scene: a violet sheet of paper with floating clay pieces on the
// left (desktop only — decorative, aria-hidden where it carries no content),
// the form on the right. On phones the form stands alone under the logo.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-svh lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Full-bleed to the window's edges; its right edge sags like soft
          clay into the lilac side where the form sits. */}
      <section className="relative hidden overflow-y-clip bg-primary p-10 text-primary-foreground lg:flex lg:flex-col lg:justify-between xl:p-14">
        <Link
          href="/"
          className="w-fit rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Logo onShell />
        </Link>

        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="animate-float absolute right-[14%] top-[18%] flex size-28 items-center justify-center rounded-xl bg-secondary text-secondary-foreground clay-fill [--r:12deg]">
            <Trophy className="size-14" strokeWidth={2} />
          </div>
          <div className="animate-float absolute right-[38%] top-[40%] flex size-24 items-center justify-center rounded-full bg-clay-mint text-text clay-fill [--r:-10deg] [animation-delay:-1.5s]">
            <BookOpen className="size-11" strokeWidth={2} />
          </div>
          <div className="animate-float absolute right-[10%] top-[52%] flex size-20 items-center justify-center rounded-lg bg-clay-bubblegum text-text clay-fill [--r:-16deg] [animation-delay:-3s]">
            <Puzzle className="size-10" strokeWidth={2} />
          </div>
          <div className="animate-float absolute left-[8%] top-[30%] size-12 rounded-md bg-clay-tangerine clay-fill [--r:20deg] [animation-delay:-2s]" />
          <div className="absolute -bottom-20 -left-16 size-72 rounded-full bg-primary-hover shadow-primary" />
        </div>
        <PaperEdge side="right" />

        <div className="relative max-w-md space-y-3">
          <p className="text-display">Học tiếng Anh, mỗi ngày một chút.</p>
          <p className="text-body-lg text-primary-foreground/85">
            Bài học theo chủ đề TOEIC, IELTS, giao tiếp, kèm trắc nghiệm chấm điểm ngay.
          </p>
        </div>
      </section>

      <div className="flex min-h-svh flex-col items-center justify-center px-4 py-8 lg:min-h-0">
        <div className="w-full max-w-md">
          <Link
            href="/"
            className="mb-8 flex justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
          >
            <Logo />
          </Link>
          {children}
        </div>
      </div>
    </main>
  );
}
