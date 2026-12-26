"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * One "shot" of the landing cartoon. Once mounted it arms itself, which
 * parks its `.fx` pieces off-stage; when a slice of
 * it scrolls into view it sets `data-inview` and the pieces play their
 * entrance (see "Scroll-triggered scenes" in globals.css). When it falls
 * back below the viewport it re-arms, so scrolling down to it again plays
 * the show again.
 */
export function Scene({
  children,
  className,
  id,
  "aria-labelledby": labelledBy,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
  "aria-labelledby"?: string;
}) {
  const ref = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Armed for everyone: with reduced motion the entrances turn into a
    // gentle fade-and-rise (globals.css) instead of the full cartoon.
    el.dataset.armed = "";
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting) {
          el.dataset.inview = "";
        } else if (entry.boundingClientRect.top > 0) {
          // Left through the bottom edge (scrolled back up): reset.
          delete el.dataset.inview;
        }
      },
      // Start the show once the scene is well onto the screen (its top a
      // quarter of the way up from the bottom), not when it merely peeks
      // in at the edge — otherwise it plays before anyone sees it.
      { rootMargin: "0px 0px -25% 0px", threshold: 0 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      delete el.dataset.armed;
      delete el.dataset.inview;
    };
  }, []);

  return (
    <section
      ref={ref}
      id={id}
      aria-labelledby={labelledBy}
      className={cn("relative overflow-x-clip", className)}
    >
      {children}
    </section>
  );
}
