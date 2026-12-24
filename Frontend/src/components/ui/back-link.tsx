import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** "Back to …" as a small white clay pill, the same on every detail page. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="clay-press inline-flex h-11 items-center gap-1.5 rounded-full bg-surface pl-3 pr-5 font-display text-[16px] font-bold text-text shadow-sm hover:text-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
    >
      <ChevronLeft className="size-5" strokeWidth={2.75} aria-hidden />
      {children}
    </Link>
  );
}
