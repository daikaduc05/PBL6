import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Crown,
  Headphones,
  Lock,
  Puzzle,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { VipBadge } from "@/components/ui/badge";
import { Scene } from "@/components/landing/scene";
import { PaperEdge } from "@/components/ui/paper-edge";
import { DemoQuiz } from "@/components/landing/demo-quiz";
import { LevelPips } from "@/components/feature/lesson-card";
import { levelInfo } from "@/lib/lesson";
import { lessonTaste, splitTitle, type TasteLine } from "@/lib/lesson-taste";
import { cn, formatVnd } from "@/lib/utils";
import { PLAN, VIP_PERKS } from "@/types/api";
import type { CategoryTreeResponse, Lesson } from "@/types/content";

// The signed-out home, played like a short cut-paper cartoon: five scenes, each
// performing its own entrance as it scrolls in (pieces drop, squash and
// settle), with the lesson belt and the learning path driven by scroll
// position itself. Every fact on it comes from the product: real lesson
// titles and counts from the content service, the real VIP price, and a
// demo question lifted from a real lesson.

/** A piece that waits off-stage until its Scene scrolls into view, then
 * plays its entrance ("Scroll-triggered scenes" in globals.css). */
const enter = "fx";
const stagger = (i: number) => ({ "--i": i }) as React.CSSProperties;
/** Entrance by name (fly-up, fly-left, fly-right, drop, unfold, slam),
 * `i` steps it after its neighbours. */
const fx = (name: string, i: number) => ({ "--fx": name, "--i": i }) as React.CSSProperties;

const FREE_PERKS = [
  "Bài học miễn phí theo chủ đề và cấp độ",
  "Quiz chấm điểm ngay, xem lại từng câu",
  "Lưu bài yêu thích, theo dõi tiến độ",
  "Nhắc học hằng ngày qua thông báo và email",
];

const STEPS: { icon: LucideIcon; title: string; text: string; tone: string }[] = [
  {
    icon: BookOpen,
    title: "Chọn bài",
    text: "Lọc theo chủ đề TOEIC, IELTS, ngữ pháp, giao tiếp và cấp độ.",
    tone: "bg-primary text-primary-foreground",
  },
  {
    icon: Headphones,
    title: "Đọc và nghe",
    text: "Giải thích bằng tiếng Việt, ví dụ tiếng Anh, có audio ở bài có phần nghe.",
    tone: "bg-clay-sky text-text",
  },
  {
    icon: Puzzle,
    title: "Làm quiz",
    text: "Trắc nghiệm cuối bài, chấm điểm ngay và chỉ ra câu sai.",
    tone: "bg-clay-tangerine text-text",
  },
  {
    icon: TrendingUp,
    title: "Xem mình tiến bộ",
    text: "Điểm cao nhất của từng bài được lưu trong mục Tiến độ.",
    tone: "bg-clay-mint text-text",
  },
];

function Hero({ lessonCount, categoryCount }: { lessonCount: number; categoryCount: number }) {
  return (
    // Full-bleed: the violet runs on from the header, and its bottom edge
    // sags like soft clay onto the table below.
    <Scene className="bg-primary text-primary-foreground" aria-labelledby="hero-title">
      <div className="relative mx-auto max-w-6xl px-6 pb-16 pt-12 sm:px-8 sm:pt-16 lg:min-h-[560px] lg:pb-16">
        {/* Floating clay set (decorative) */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div
            style={fx("drop", 0)}
            className="fx absolute -right-16 top-10 size-64 rounded-full bg-primary-hover shadow-primary"
          />
          <div style={fx("drop", 6)} className="fx absolute right-[8%] top-[14%] hidden lg:block">
            <div className="animate-float flex size-32 items-center justify-center rounded-xl bg-secondary font-display text-7xl font-extrabold text-secondary-foreground clay-fill [--r:10deg]">
              A
            </div>
          </div>
          <div style={fx("drop", 8)} className="fx absolute right-[30%] top-[46%] hidden lg:block">
            <div className="animate-float flex size-24 items-center justify-center rounded-full bg-clay-mint font-display text-5xl font-extrabold text-text clay-fill [--r:-12deg] [animation-delay:-1.2s]">
              b
            </div>
          </div>
          <div style={fx("drop", 10)} className="fx absolute right-[6%] top-[58%] hidden lg:block">
            <div className="animate-float flex size-28 items-center justify-center rounded-lg bg-clay-bubblegum font-display text-6xl font-extrabold text-text clay-fill [--r:-6deg] [animation-delay:-2.4s]">
              C
            </div>
          </div>
          <div style={fx("drop", 7)} className="fx absolute right-[24%] top-[10%] hidden lg:block">
            <div className="animate-float flex size-16 items-center justify-center rounded-md bg-clay-tangerine text-text clay-fill [--r:16deg] [animation-delay:-0.6s]">
              <Puzzle className="size-8" strokeWidth={2.25} />
            </div>
          </div>
          <div style={fx("drop", 9)} className="fx absolute right-[42%] top-[6%] hidden xl:block">
            <div className="animate-float flex size-14 items-center justify-center rounded-full bg-clay-sky text-text clay-fill [animation-delay:-3s]">
              <Headphones className="size-7" strokeWidth={2.25} />
            </div>
          </div>
          {/* phone: a smaller trio along the top edge */}
          <div className="absolute bottom-14 right-3 flex gap-2 max-[374px]:hidden sm:bottom-16 sm:right-8 lg:hidden">
            <span className="animate-float flex size-14 items-center justify-center rounded-lg bg-secondary font-display text-3xl font-extrabold text-secondary-foreground clay-fill [--r:12deg]">
              A
            </span>
            <span className="animate-float mt-8 flex size-12 items-center justify-center rounded-full bg-clay-mint font-display text-2xl font-extrabold text-text clay-fill [--r:-10deg] [animation-delay:-1.5s]">
              b
            </span>
          </div>
        </div>

        <div className="relative max-w-2xl">
          <h1 id="hero-title" className="text-display">
            <span className="fx inline-block" style={fx("drop", 0)}>
              Tiếng Anh
            </span>{" "}
            <span className="fx inline-block" style={fx("drop", 1)}>
              dễ như
            </span>{" "}
            <span
              className="fx ml-1 mt-2 inline-block -rotate-2 rounded-lg bg-secondary px-4 pb-1 pt-[0.3em] text-secondary-foreground clay-fill"
              style={fx("slam", 3)}
            >
              cắt dán.
            </span>
          </h1>
          <p
            className="fx mt-7 max-w-xl text-body-lg text-primary-foreground/90"
            style={fx("fly-up", 4)}
          >
            Bài học từ vựng, ngữ pháp và giao tiếp theo chủ đề TOEIC, IELTS. Học xong làm quiz, điểm
            được lưu lại để bạn thấy mình tiến bộ từng ngày.
          </p>

          <div className="fx mt-9 flex flex-wrap gap-3" style={fx("fly-up", 5)}>
            <Button asChild size="lg" variant="outline" className="border-transparent text-primary">
              <Link href="/register">
                Bắt đầu miễn phí
                <ArrowRight className="size-5" strokeWidth={2.75} aria-hidden />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="ghost"
              className="text-primary-foreground ring-2 ring-white/40 hover:bg-white/15 hover:text-primary-foreground"
            >
              <Link href="/login">Tôi đã có tài khoản</Link>
            </Button>
          </div>

          <ul className="fx mt-10 flex flex-wrap gap-2.5" style={fx("fly-up", 6)}>
            {[
              lessonCount > 0 ? `${lessonCount} bài học` : null,
              categoryCount > 0 ? `${categoryCount} chủ đề` : null,
              "Quiz chấm điểm ngay",
            ]
              .filter(Boolean)
              .map((t) => (
                <li
                  key={t}
                  className="tabular rounded-full bg-white/15 px-4 py-2 font-display text-[16px] font-bold"
                >
                  {t}
                </li>
              ))}
          </ul>
        </div>

        <a
          href="#belt-title"
          className="absolute bottom-2 left-1/2 hidden -translate-x-1/2 sm:bottom-4 sm:flex flex-col items-center gap-1 rounded-md px-3 py-1 text-body-sm font-bold text-primary-foreground/80 hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Lướt xuống xem tiếp
          <ChevronDown className="size-6 animate-bounce" strokeWidth={2.75} aria-hidden />
        </a>
      </div>
      <PaperEdge side="bottom" />
    </Scene>
  );
}

/** One line from inside a lesson, written the way it is on a study card. */
function TasteRow({ line }: { line: TasteLine }) {
  if (line.to) {
    return (
      <li className="flex items-center gap-2 whitespace-nowrap font-display text-[16px] font-bold text-text">
        <span className="rounded-sm bg-surface-2 px-2 py-0.5">{line.en}</span>
        <ArrowRight className="size-4 text-clay-tangerine" strokeWidth={3} aria-label="thành" />
        <span className="rounded-sm bg-secondary-soft px-2 py-0.5">{line.to}</span>
      </li>
    );
  }
  if (line.mark && !line.vi) {
    const at = line.en.indexOf(line.mark);
    return (
      <li className="text-[17px] leading-snug text-text">
        {at < 0 ? (
          line.en
        ) : (
          <>
            {line.en.slice(0, at)}
            <mark className="-mx-0.5 -rotate-1 rounded-[3px] bg-secondary-soft px-1 font-bold text-text [box-decoration-break:clone]">
              {line.mark}
            </mark>
            {line.en.slice(at + line.mark.length)}
          </>
        )}
      </li>
    );
  }
  return (
    <li className="leading-snug">
      <span className="font-display text-[17px] font-bold text-text">{line.en}</span>
      {line.pos && <span className="ml-1.5 text-caption italic text-text-muted">({line.pos})</span>}
      {line.vi && <span className="block text-body-sm text-text-muted">{line.vi}</span>}
    </li>
  );
}

function BeltCard({
  lesson,
  category,
  index,
}: {
  lesson: Lesson;
  category?: string;
  index: number;
}) {
  const info = levelInfo(lesson.level);
  const { kicker, main } = splitTitle(lesson.title);
  const taste = lessonTaste(lesson.body);
  const locked = lesson.access === "vip" && taste.length === 0;
  return (
    <li
      style={
        {
          ...fx(["drop", "fly-up"][index % 2]!, Math.min(index, 5)),
          rotate: `${index % 2 ? 1.5 : -1.5}deg`,
        } as React.CSSProperties
      }
      className={cn("w-[280px] shrink-0 sm:w-[340px]", enter)}
    >
      <Link
        href={`/login?next=/lessons/${lesson.id}`}
        className="clay-press group/card flex h-full flex-col overflow-hidden rounded-lg bg-surface shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40"
      >
        <span className={cn("flex h-12 items-center gap-3 px-5", info.clay)}>
          <LevelPips level={lesson.level} className="text-text" />
          {category && (
            <span className="truncate font-display text-[15px] font-bold text-text/80">
              {category}
            </span>
          )}
          {lesson.access === "vip" && <VipBadge className="ml-auto shrink-0" />}
        </span>

        <span className="flex flex-1 flex-col gap-4 p-5">
          <span className="block">
            {kicker && (
              <span className="mb-1 block text-caption font-bold uppercase tracking-wide text-text-muted">
                {kicker}
              </span>
            )}
            <span className="line-clamp-2 font-display text-[21px] font-extrabold leading-tight text-text group-hover/card:text-primary">
              {main}
            </span>
          </span>

          {taste.length > 0 ? (
            <ul
              aria-label="Trích từ bài học"
              className="space-y-2.5 rounded-md border-l-4 border-clay-bubblegum/60 bg-background/70 py-3 pl-4 pr-3"
            >
              {taste.map((t) => (
                <TasteRow key={t.en} line={t} />
              ))}
            </ul>
          ) : locked ? (
            <span className="relative block overflow-hidden rounded-md bg-background/70 px-4 py-3">
              {/* stand-in lines for the hidden body, not real text */}
              <span aria-hidden className="block space-y-2.5 blur-[3px]">
                <span className="block h-3.5 w-3/4 rounded-sm bg-text/25" />
                <span className="block h-3 w-1/2 rounded-sm bg-text/15" />
                <span className="block h-3.5 w-2/3 rounded-sm bg-text/25" />
                <span className="block h-3 w-2/5 rounded-sm bg-text/15" />
              </span>
              <span className="absolute inset-0 flex items-center justify-center gap-2 font-display text-[16px] font-bold text-text">
                <Lock className="size-4" strokeWidth={2.75} aria-hidden />
                Mở khóa với VIP
              </span>
            </span>
          ) : null}

          <span className="mt-auto inline-flex items-center gap-2 font-display text-[17px] font-bold text-primary">
            {locked ? "Xem bài VIP" : "Học thử"}
            <ArrowRight
              className="size-5 transition-transform group-hover/card:translate-x-1"
              strokeWidth={2.75}
              aria-hidden
            />
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Up to ten lessons for the belt: ones with something to show from inside first,
 * spread across categories, with two VIP lessons tucked in between. */
function pickShowcase(lessons: Lesson[]): Lesson[] {
  const open = lessons.filter((l) => lessonTaste(l.body).length > 0);
  const vip = lessons.filter((l) => l.access === "vip" && !open.includes(l));
  const seen = new Set<string>();
  const onePerCategory = open.filter((l) => !seen.has(l.category_id) && seen.add(l.category_id));
  const spread = [...onePerCategory, ...open.filter((l) => !onePerCategory.includes(l))];
  const [a, b, c, d, ...more] = spread;
  const picked = [a, vip[0], b, c, vip[1], d, ...more, ...vip.slice(2)].filter((l): l is Lesson =>
    Boolean(l),
  );
  return (picked.length >= 3 ? picked : lessons).slice(0, 10);
}

function LessonBelt({
  lessons,
  categories,
}: {
  lessons: Lesson[];
  categories: CategoryTreeResponse[];
}) {
  if (lessons.length === 0) return null;
  const categoryNames = new Map<string, string>();
  const walk = (list: CategoryTreeResponse[]) =>
    list.forEach((c) => {
      categoryNames.set(c.id, c.name);
      walk(c.children ?? []);
    });
  walk(categories);
  const shown = pickShowcase(lessons);
  return (
    <Scene className="px-4 py-16 sm:px-6 sm:py-24" aria-labelledby="belt-title">
      <div className="mx-auto max-w-6xl">
        <h2 id="belt-title" className={cn("text-h1 max-w-2xl text-text", enter)}>
          Cả kho bài học thật, chọn món nào cũng được.
        </h2>
        <ul className="mt-6 flex flex-wrap gap-2.5">
          {categories.map((c, i) => (
            <li
              key={c.id}
              style={stagger(i + 1)}
              className={cn(
                "rounded-full bg-surface px-4 py-2 font-display text-[16px] font-bold text-text shadow-sm",
                enter,
              )}
            >
              {c.name}
            </li>
          ))}
        </ul>
      </div>

      {/* Full width: the row runs edge to edge of the page, past the column. */}
      <div className="belt -mx-4 mt-8 sm:-mx-6">
        <ul
          aria-label="Một số bài học"
          className="belt-track"
          style={{ "--belt-dur": `${shown.length * 4}s` } as React.CSSProperties}
        >
          {shown.map((l, i) => (
            <BeltCard key={l.id} lesson={l} category={categoryNames.get(l.category_id)} index={i} />
          ))}
        </ul>
      </div>

      <div className="mx-auto max-w-6xl">
        <div className={cn("mt-4 flex justify-center", enter)}>
          <Button asChild size="lg">
            <Link href="/register">
              Xem tất cả bài học
              <ArrowRight className="size-5" strokeWidth={2.75} aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
    </Scene>
  );
}

function QuizScene() {
  return (
    <Scene className="overflow-x-clip px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="demo-title">
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-4">
          <h2 id="demo-title" className={cn("text-h1 text-text", enter)}>
            Thử một câu, không cần đăng ký.
          </h2>
          <p className={cn("max-w-md text-body-lg text-text-muted", enter)} style={stagger(1)}>
            Mỗi bài học có quiz như thế này. Chọn sai thì có gợi ý, chọn đúng thì có lời giải thích.
          </p>
        </div>

        <div className="relative">
          {/* the slab the card lands on */}
          <div
            aria-hidden
            style={fx("slam", 1)}
            className="fx absolute -inset-3 rotate-[-3deg] rounded-xl bg-clay-tangerine clay-fill sm:-inset-5"
          />
          <div className={cn("tape relative", enter)} style={fx("drop", 3)}>
            <DemoQuiz />
          </div>
        </div>
      </div>
    </Scene>
  );
}

function StepsScene() {
  return (
    <Scene className="px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="steps-title">
      <div className="mx-auto max-w-6xl">
        <h2 id="steps-title" className={cn("text-h1 max-w-xl text-text", enter)}>
          Một vòng học chỉ vài phút.
        </h2>

        <div className="relative mt-14">
          {/* The path between the steps draws itself as you scroll. */}
          <svg
            aria-hidden
            viewBox="0 0 1000 80"
            preserveAspectRatio="none"
            className="absolute left-10 right-[calc(25%-3.625rem)] top-0 hidden h-20 lg:block"
          >
            <path
              d="M0 40 C 110 8, 220 72, 333 40 S 560 8, 666 40 S 890 72, 1000 40"
              fill="none"
              stroke="var(--primary)"
              strokeOpacity="0.35"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray="0.001 0.04"
              pathLength={1}
            />
            <path
              d="M0 40 C 110 8, 220 72, 333 40 S 560 8, 666 40 S 890 72, 1000 40"
              fill="none"
              stroke="var(--primary)"
              strokeWidth="10"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={1}
              className="fx-draw"
            />
          </svg>

          <ol className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  style={fx("unfold", i * 2 + 1)}
                  className={cn("flex flex-col items-start", enter)}
                >
                  <span
                    className={cn(
                      "flex size-20 items-center justify-center rounded-xl clay-fill",
                      i % 2 ? "rotate-6" : "-rotate-6",
                      step.tone,
                    )}
                  >
                    <Icon className="size-10" strokeWidth={2.25} aria-hidden />
                  </span>
                  <div className="mt-5 w-full rounded-lg bg-surface p-5 shadow-sm">
                    <h3 className="text-h3 text-text">{step.title}</h3>
                    <p className="mt-1.5 text-body text-text-muted">{step.text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </Scene>
  );
}

function PricingScene() {
  return (
    <Scene className="px-4 pb-28 pt-10 sm:px-6 sm:pb-36 sm:pt-16" aria-labelledby="price-title">
      <div className="mx-auto max-w-6xl">
        <h2 id="price-title" className={cn("text-h1 max-w-xl text-text", enter)}>
          Bắt đầu miễn phí. Lên VIP khi bạn muốn.
        </h2>

        <div className="mt-12 grid items-stretch gap-6 md:grid-cols-2">
          <div
            style={fx("fly-left", 1)}
            className={cn("tape flex flex-col rounded-xl bg-surface p-7 shadow-md sm:p-9", enter)}
          >
            <h3 className="text-h2 text-text">Miễn phí</h3>
            <p className="mt-2 font-display text-5xl font-extrabold text-text">0₫</p>
            <ul className="mt-7 flex-1 space-y-3">
              {FREE_PERKS.map((p) => (
                <li key={p} className="flex items-start gap-3 text-body text-text">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-clay-mint text-text">
                    <Check className="size-4" strokeWidth={3.5} aria-hidden />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <Button asChild size="lg" variant="outline" className="mt-8 w-full">
              <Link href="/register">Tạo tài khoản miễn phí</Link>
            </Button>
          </div>

          <div
            style={fx("fly-right", 2)}
            className={cn(
              "relative flex flex-col overflow-hidden rounded-xl bg-gradient-to-b from-secondary-soft to-secondary p-7 text-secondary-foreground clay-fill sm:p-9",
              enter,
            )}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/30"
            />
            <div className="relative flex items-center justify-between gap-3">
              <h3 className="text-h2">{PLAN.name}</h3>
              <span className="animate-float flex size-14 items-center justify-center rounded-lg bg-surface shadow-sm [--r:10deg]">
                <Crown className="size-8 fill-secondary text-warning" strokeWidth={2} aria-hidden />
              </span>
            </div>
            <p className="relative mt-2 font-display text-5xl font-extrabold">
              <span className="tabular">{formatVnd(PLAN.amount)}</span>
              <span className="text-xl opacity-75"> / {PLAN.duration_days} ngày</span>
            </p>
            <ul className="relative mt-7 flex-1 space-y-3">
              {["Mọi thứ của gói miễn phí", ...VIP_PERKS].map((p) => (
                <li key={p} className="flex items-start gap-3 text-body">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-surface text-success">
                    <Check className="size-4" strokeWidth={3.5} aria-hidden />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <Button asChild size="lg" className="relative mt-8 w-full">
              <Link href="/login?next=/checkout">
                <Crown className="size-5" strokeWidth={2.5} aria-hidden />
                Nâng cấp VIP
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </Scene>
  );
}

function OutroScene() {
  return (
    // Full-bleed again: the page closes on the same violet it opened with.
    <Scene
      className="bg-primary px-6 pb-10 pt-16 text-center text-primary-foreground sm:pt-24"
      aria-labelledby="outro-title"
    >
      <PaperEdge side="top" />
      <span
        aria-hidden
        className="animate-float pointer-events-none absolute left-[8%] top-28 size-14 rounded-md bg-clay-bubblegum clay-fill [--r:14deg] max-sm:hidden"
      />
      <span
        aria-hidden
        className="animate-float pointer-events-none absolute bottom-24 right-[9%] size-20 rounded-full bg-clay-mint clay-fill [animation-delay:-2s] max-sm:hidden"
      />
      <span
        aria-hidden
        className="animate-float pointer-events-none absolute right-[24%] top-24 size-10 rounded-full bg-secondary clay-fill [animation-delay:-1s] max-sm:hidden"
      />
      <div className="relative mx-auto max-w-2xl">
        <h2 id="outro-title" className={cn("text-h1", enter)} style={fx("unfold", 0)}>
          Dán bài học đầu tiên lên bàn ngay hôm nay.
        </h2>
        <p
          className={cn("mx-auto mt-3 max-w-lg text-body-lg text-primary-foreground/85", enter)}
          style={stagger(1)}
        >
          Chỉ cần họ tên, email và mật khẩu.
        </p>
        <div className={cn("mt-8", enter)} style={stagger(2)}>
          <Button asChild size="lg" variant="outline" className="border-transparent text-primary">
            <Link href="/register">
              Bắt đầu miễn phí
              <ArrowRight className="size-5" strokeWidth={2.75} aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
      <p className="relative mt-20 text-body-sm font-bold text-primary-foreground/70">
        © English Self-Study
      </p>
    </Scene>
  );
}

export function Landing({
  lessons,
  lessonTotal,
  categories,
}: {
  lessons: Lesson[];
  lessonTotal: number;
  categories: CategoryTreeResponse[];
}) {
  return (
    <>
      <Hero lessonCount={lessonTotal} categoryCount={categories.length} />
      <LessonBelt lessons={lessons} categories={categories} />
      <QuizScene />
      <StepsScene />
      <PricingScene />
      <OutroScene />
    </>
  );
}
