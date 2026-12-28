"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Crown, Send, Square, Trash2, X } from "lucide-react";
import { Lion } from "@/components/coach/lion";
import { RoadmapCard } from "@/components/coach/roadmap-card";
import { LessonBody } from "@/components/feature/lesson-body";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useAssistantStatus, useCoachChat, useRecommendations } from "@/hooks/use-coach";
import { onAskLeo } from "@/lib/ask-leo";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/coach";

const MAX_QUESTION = 2000;

/** Leo the lion, the study coach, on every signed-in page. */
export function StudyCoach({
  userId,
  fullName,
  isVip,
}: {
  userId: string;
  fullName: string;
  isVip: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [question, setQuestion] = React.useState("");
  const openerRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(
    () =>
      onAskLeo((text) => {
        setQuestion(text);
        setOpen(true);
      }),
    [],
  );

  // On a phone the panel covers the page, so following a lesson link in an
  // answer has to uncover it. The conversation is kept.
  React.useEffect(() => {
    if (window.innerWidth < 640) setOpen(false);
  }, [pathname]);

  // The opener is unmounted while the panel is open: focus it once it is back.
  const wasOpen = React.useRef(false);
  React.useEffect(() => {
    if (wasOpen.current && !open) openerRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  const close = () => {
    setOpen(false);
    setQuestion("");
  };

  // Not during a quiz: it is there to check what the learner knows alone.
  if (pathname.startsWith("/quiz")) return null;

  return (
    <>
      {!open && (
        <Launcher
          ref={openerRef}
          fullName={fullName}
          isVip={isVip}
          pathname={pathname}
          onOpen={() => setOpen(true)}
        />
      )}

      {open && (
        <section
          role="dialog"
          aria-label="Leo, trợ lý học tập"
          onKeyDown={(e) => e.key === "Escape" && close()}
          className="fixed inset-x-2 bottom-2 top-20 z-[var(--z-modal)] flex flex-col overflow-hidden rounded-xl bg-surface shadow-lg sm:left-auto sm:right-6 sm:top-auto sm:h-[min(640px,calc(100svh-7rem))] sm:w-[420px] lg:bottom-6"
        >
          {isVip ? (
            <Conversation
              userId={userId}
              lessonId={lessonIdFrom(pathname)}
              question={question}
              onClose={close}
            />
          ) : (
            <>
              <PanelHeader onClose={close} />
              <div className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center">
                <Lion mood="dance" talking className="h-48" />
                <p className="text-body text-text">
                  Mình là Leo! Mình xem điểm và bài bạn đã học để gợi ý hướng học tiếp và giải đáp
                  thắc mắc. Trò chuyện với mình là tính năng của tài khoản VIP.
                </p>
                <Button asChild variant="secondary">
                  <Link href="/checkout" onClick={() => setOpen(false)}>
                    <Crown className="size-5" strokeWidth={2.5} aria-hidden />
                    Nâng cấp VIP
                  </Link>
                </Button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}

const FIRST_LINE_MS = 1_500;
const SPEAKING_MS = 9_000;
const QUIET_MS = 30_000;
const MUTED_KEY = "coach:muted";

/** The lion standing in the corner. Every so often he dances and says
 * something; closing his speech bubble keeps him quiet for this tab. */
const Launcher = React.forwardRef<
  HTMLButtonElement,
  { fullName: string; isVip: boolean; pathname: string; onOpen: () => void }
>(function Launcher({ fullName, isVip, pathname, onOpen }, ref) {
  const { data: recommendations = [] } = useRecommendations();
  // Counts up: odd while speaking, even while quiet.
  const [turn, setTurn] = React.useState(0);
  const [muted, setMuted] = React.useState(true);
  const [hovered, setHovered] = React.useState(false);
  const speaking = !muted && turn % 2 === 1;

  React.useEffect(() => setMuted(sessionStorage.getItem(MUTED_KEY) === "1"), []);
  React.useEffect(() => {
    // Under the pointer he holds still, so the bubble can be read and clicked.
    if (muted || hovered) return;
    const wait = turn === 0 ? FIRST_LINE_MS : speaking ? SPEAKING_MS : QUIET_MS;
    const timer = setTimeout(() => setTurn((t) => t + 1), wait);
    return () => clearTimeout(timer);
  }, [turn, muted, hovered, speaking]);

  const next = recommendations.find((r) => pathname !== `/lessons/${r.lesson_id}`);
  // Vietnamese given names come last.
  const givenName = fullName.trim().split(/\s+/).at(-1);
  const lines: { text: string; href?: string }[] = [
    { text: `Gràooo! Chào ${givenName || "bạn"}, mình là Leo. Hôm nay học gì nào?` },
    ...(next
      ? [
          {
            text: `Mình chọn cho bạn bài “${next.title}”. Vào học luôn nhé!`,
            href: `/lessons/${next.lesson_id}`,
          },
        ]
      : []),
    {
      text: isVip
        ? "Có chỗ nào chưa hiểu? Bấm vào mình rồi hỏi nhé!"
        : "Mỗi ngày một bài ngắn thôi là tiến bộ rồi đó!",
    },
    { text: "Let’s dance! Nhảy một chút cho tỉnh rồi học tiếp nào!" },
  ];
  const line = lines[Math.floor(turn / 2) % lines.length];

  function mute() {
    setMuted(true);
    sessionStorage.setItem(MUTED_KEY, "1");
  }

  return (
    <div
      className="pointer-events-none fixed bottom-24 right-3 z-[var(--z-sticky)] flex items-end gap-1 lg:bottom-4 lg:right-6"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {speaking && (
        <div className="animate-pop pointer-events-auto relative mb-14 w-56 origin-bottom-right rounded-xl border-2 border-primary bg-surface py-3 pl-4 pr-10 shadow-md lg:mb-24 lg:w-64">
          {line.href ? (
            <Link
              href={line.href}
              className="text-body-sm font-bold text-primary underline decoration-primary/30 hover:decoration-primary"
            >
              {line.text}
            </Link>
          ) : (
            <p className="text-body-sm font-bold text-text">{line.text}</p>
          )}
          <button
            type="button"
            aria-label="Cho Leo im lặng"
            title="Cho Leo im lặng"
            onClick={mute}
            className="absolute right-0 top-0 flex size-11 items-center justify-center rounded-md text-text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" strokeWidth={2.5} aria-hidden />
          </button>
          <span
            aria-hidden
            className="absolute -bottom-[9px] right-5 size-4 rotate-45 border-b-2 border-r-2 border-primary bg-surface"
          />
        </div>
      )}
      <button
        ref={ref}
        type="button"
        aria-haspopup="dialog"
        onClick={onOpen}
        className="pointer-events-auto flex flex-col items-center rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40"
      >
        <Lion
          mood={speaking || hovered ? "dance" : "idle"}
          talking={speaking}
          className="h-24 lg:h-36"
        />
        <span className="clay-fill -mt-1 rounded-full bg-secondary px-3 py-1.5 font-display text-[15px] font-bold leading-none text-secondary-foreground max-lg:sr-only">
          Hỏi Leo
        </span>
      </button>
    </div>
  );
});

function lessonIdFrom(pathname: string): string | null {
  return /^\/lessons\/([0-9a-f-]{36})$/i.exec(pathname)?.[1] ?? null;
}

function PanelHeader({
  onClose,
  lion,
  children,
}: {
  onClose: () => void;
  lion?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex items-center gap-1 bg-primary py-2 pl-4 pr-2 text-primary-foreground">
      {lion}
      <h2 className="flex-1 pl-1 font-display text-lg font-bold">Leo, trợ lý học tập</h2>
      {children}
      <HeaderButton label="Đóng" onClick={onClose}>
        <X className="size-5" strokeWidth={2.5} aria-hidden />
      </HeaderButton>
    </header>
  );
}

function HeaderButton({ label, ...props }: { label: string } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex size-11 items-center justify-center rounded-md hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"
      {...props}
    />
  );
}

/** True while an answer is arriving and for a moment after, because answers
 * arrive much faster than anyone could say them. */
function useTalking(last: ChatMessage | undefined, pending: boolean): boolean {
  const [talking, setTalking] = React.useState(false);
  const arriving = pending && last?.role === "assistant";
  const length = last?.content.length ?? 0;
  React.useEffect(() => {
    if (arriving) setTalking(true);
  }, [arriving]);
  React.useEffect(() => {
    if (!talking || arriving) return;
    const timer = setTimeout(() => setTalking(false), Math.min(7_000, 1_500 + length * 15));
    return () => clearTimeout(timer);
  }, [talking, arriving, length]);
  return talking && !(pending && last?.role === "user");
}

function Conversation({
  userId,
  lessonId,
  question,
  onClose,
}: {
  userId: string;
  lessonId: string | null;
  /** Put into the input, for the learner to check and send. */
  question: string;
  onClose: () => void;
}) {
  const status = useAssistantStatus(true);
  const { messages, pending, error, send, stop, clear } = useCoachChat(userId);
  const [draft, setDraft] = React.useState("");
  const thinking = pending && messages.at(-1)?.role === "user";
  const talking = useTalking(messages.at(-1), pending);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const endRef = React.useRef<HTMLDivElement>(null);

  const off = status.data?.enabled === false;
  const usedUp = status.data?.remaining === 0;
  const blocked = off || usedUp;

  React.useEffect(() => inputRef.current?.focus(), []);
  React.useEffect(() => {
    if (question) setDraft(question);
  }, [question]);
  React.useEffect(() => {
    // An empty chat starts at the top, where Leo is dancing.
    if (messages.length > 0 || error) endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, error]);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || pending || blocked) return;
    setDraft("");
    if (!(await send(question, lessonId))) setDraft((d) => d || question);
  }

  const starters = [
    lessonId ? "Giải thích ngắn gọn bài này giúp mình" : "Mình nên học gì tiếp theo?",
    "Mình đang yếu ở chủ đề nào?",
    "Đề xuất lộ trình học cho mình",
  ];

  return (
    <>
      <PanelHeader
        onClose={onClose}
        lion={
          messages.length > 0 && (
            <Lion
              headOnly
              mood={thinking ? "think" : talking ? "dance" : "idle"}
              talking={talking}
              className="size-14 rounded-full bg-surface"
            />
          )
        }
      >
        {messages.length > 0 && (
          <HeaderButton label="Xoá cuộc trò chuyện" onClick={clear} disabled={pending}>
            <Trash2 className="size-5" strokeWidth={2.25} aria-hidden />
          </HeaderButton>
        )}
      </PanelHeader>

      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        {messages.length === 0 && (
          <div className="space-y-4">
            <Lion mood="dance" talking className="mx-auto h-36 pt-2" />
            <p className="text-body text-text">
              Chào bạn, mình là Leo! Mình xem được điểm và bài bạn đã học, nên cứ hỏi về việc học
              của bạn nhé.
            </p>
            {!blocked && (
              <ul className="space-y-2">
                {starters.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => void ask(s)}
                      className="min-h-11 w-full rounded-md border-2 border-border px-4 py-2 text-left text-body-sm font-bold text-text hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="space-y-4" role="log" aria-busy={pending}>
          {messages.map((m, i) => (
            <React.Fragment key={i}>
              {m.content.trim() && (
                <div
                  className={cn(
                    "w-fit max-w-[90%] rounded-lg px-4 py-3 [overflow-wrap:anywhere]",
                    m.role === "user"
                      ? "ml-auto whitespace-pre-wrap bg-primary text-body-sm text-primary-foreground"
                      : "bg-surface-2",
                  )}
                >
                  <span className="sr-only">{m.role === "user" ? "Bạn: " : "Leo: "}</span>
                  {m.role === "user" ? (
                    m.content
                  ) : (
                    <LessonBody
                      markdown={m.content}
                      className="space-y-3 text-body-sm [&_h2]:pt-1 [&_h2]:text-body [&_h2]:font-bold [&_h3]:pt-1 [&_h3]:text-body [&_h3]:font-bold"
                    />
                  )}
                </div>
              )}
              {m.roadmap && <RoadmapCard proposal={m.roadmap} />}
            </React.Fragment>
          ))}
        </div>

        {thinking && (
          <p className="flex items-center gap-2 text-body-sm text-text-muted" role="status">
            <Spinner className="size-4" /> Leo đang suy nghĩ…
          </p>
        )}
        {error && (
          <p role="alert" className="text-body-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="space-y-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
        }}
      >
        <div className="flex items-end gap-2">
          <Textarea
            ref={inputRef}
            aria-label="Câu hỏi cho Leo"
            placeholder={lessonId ? "Hỏi về bài đang mở…" : "Hỏi về việc học của bạn…"}
            rows={2}
            maxLength={MAX_QUESTION}
            value={draft}
            disabled={blocked}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // isComposing: Enter that only confirms a Vietnamese IME word.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask(draft);
              }
            }}
            className="resize-none"
          />
          {pending ? (
            <Button type="button" size="icon" variant="outline" aria-label="Dừng" onClick={stop}>
              <Square className="size-5" aria-hidden />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Gửi" disabled={blocked || !draft.trim()}>
              <Send className="size-5" aria-hidden />
            </Button>
          )}
        </div>
        <p className="text-caption text-text-muted">
          {off
            ? "Leo đang tạm nghỉ."
            : usedUp
              ? "Bạn đã dùng hết tin nhắn hôm nay. Mai quay lại nhé."
              : `${status.data ? `Còn ${status.data.remaining}/${status.data.daily_limit} tin hôm nay. ` : ""}Câu hỏi, tên và tiến độ học của bạn được gửi tới OpenAI. AI có thể trả lời sai.`}
        </p>
      </form>
    </>
  );
}
