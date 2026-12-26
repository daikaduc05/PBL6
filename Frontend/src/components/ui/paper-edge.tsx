import { cn } from "@/lib/utils";

/**
 * The scissor-cut edge where a violet sheet ends: two strips of coloured
 * paper (mint under yellow) peek out from under it before the cream table
 * shows, each layer casting a small shadow on the one beneath — the
 * layered look of cut-paper art.
 *
 * It hangs just outside `side` of the parent sheet (which must be
 * `relative` and must not clip that side), so the notebook page shows
 * through wherever the paper is cut away. Decorative only.
 */
export function PaperEdge({
  side = "bottom",
  className,
}: {
  side?: "bottom" | "top" | "right";
  className?: string;
}) {
  const vertical = side === "right";
  // Each layer is the sheet above it, cut a little further along: the
  // violet sheet (top layer) ends first, then yellow, then mint.
  const cuts = vertical
    ? [
        // x positions of each layer's cut edge along a 0–1000 height
        "M0 0 H44 C 20 160, 66 320, 38 500 S 18 820, 50 1000 H0 Z",
        "M0 0 H60 C 36 170, 80 330, 54 510 S 34 830, 66 1000 H0 Z",
        "M0 0 H74 C 50 180, 96 340, 68 520 S 48 840, 80 1000 H0 Z",
      ]
    : [
        "M0 0 V54 C 200 92, 380 20, 600 48 S 980 96, 1180 56 S 1380 34, 1440 48 V0 Z",
        "M0 0 V70 C 220 106, 400 36, 620 64 S 1000 110, 1200 72 S 1390 50, 1440 64 V0 Z",
        "M0 0 V86 C 190 118, 410 54, 640 80 S 990 122, 1210 88 S 1400 66, 1440 80 V0 Z",
      ];
  const fills = ["var(--primary)", "var(--secondary)", "var(--clay-mint)"];

  return (
    <svg
      aria-hidden
      viewBox={vertical ? "0 0 90 1000" : "0 0 1440 120"}
      preserveAspectRatio="none"
      className={cn(
        "pointer-events-none absolute",
        "z-[1]",
        vertical
          ? "inset-y-0 left-full -ml-px h-full w-16 xl:w-20"
          : "inset-x-0 h-14 w-full sm:h-20",
        side === "bottom" && "top-full -mt-px",
        side === "top" && "bottom-full -mb-px rotate-180",
        className,
      )}
    >
      <defs>
        <filter id="paper-edge-shadow" x="-5%" y="-20%" width="110%" height="160%">
          <feDropShadow
            dx={vertical ? 3 : 0}
            dy={vertical ? 0 : 3}
            stdDeviation="3"
            floodColor="rgb(70 45 20)"
            floodOpacity="0.35"
          />
        </filter>
      </defs>
      {/* bottom-most strip first, the violet sheet last (on top) */}
      {[2, 1, 0].map((layer) => (
        <path key={layer} d={cuts[layer]} fill={fills[layer]} filter="url(#paper-edge-shadow)" />
      ))}
    </svg>
  );
}
