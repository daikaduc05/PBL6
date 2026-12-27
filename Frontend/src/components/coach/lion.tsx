import { cn } from "@/lib/utils";

export type LionMood = "idle" | "dance" | "think";

const PAPERS = [
  "var(--clay-bubblegum)",
  "var(--clay-tangerine)",
  "var(--secondary)",
  "var(--clay-mint)",
  "var(--clay-sky)",
  "var(--primary)",
];
const FUR = "#ffb52e";
const FUR_DARK = "#f0982a";
const CREAM = "#fff3d6";
const INK = "#3a2412";

/** Leo, the study coach's paper-cut lion. Purely decorative: whatever he
 * "says" is real text next to him. Every joint is a `lion-*` group that
 * globals.css moves, by mood. Drawn in a 200×240 box; `headOnly` crops to
 * the head so the face still reads at icon size. */
export function Lion({
  mood = "idle",
  talking = false,
  headOnly = false,
  className,
}: {
  mood?: LionMood;
  talking?: boolean;
  headOnly?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox={headOnly ? "0 0 150 150" : "0 0 200 240"}
      className={cn("lion", className)}
      data-mood={mood}
      data-talking={talking || undefined}
      aria-hidden
      focusable="false"
    >
      <g transform={headOnly ? "translate(-25 -10)" : undefined}>
        {!headOnly && (
          <>
            <ellipse cx="100" cy="230" rx="50" ry="6" fill="#462d14" opacity="0.18" />
            <g className="lion-notes" fontSize="26" fontWeight="800">
              <text x="6" y="92" fill="var(--clay-bubblegum)">
                ♪
              </text>
              <text x="176" y="80" fill="var(--clay-sky)">
                ♫
              </text>
              <text x="166" y="150" fill="var(--clay-mint)">
                ♪
              </text>
            </g>
          </>
        )}
        <g className="lion-hop">
          {!headOnly && (
            <>
              <g className="lion-tail">
                <path
                  d="M128 200 C160 204 172 184 164 162"
                  fill="none"
                  stroke={FUR_DARK}
                  strokeWidth="9"
                  strokeLinecap="round"
                />
                <path
                  d="M164 168 C148 156 156 140 166 132 C178 142 182 158 164 168Z"
                  fill="var(--clay-bubblegum)"
                />
                <path
                  d="M165 166 C158 156 160 148 166 142 C172 150 172 158 165 166Z"
                  fill="var(--secondary)"
                />
              </g>
              <g className="lion-leg-l">
                <path d="M84 190V218" stroke={FUR_DARK} strokeWidth="20" strokeLinecap="round" />
                <path d="M64 230C62 216 76 212 95 214V230Z" fill="var(--clay-sky)" />
                <path d="M64 230H95" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
              </g>
              <g className="lion-leg-r">
                <path d="M116 190V218" stroke={FUR_DARK} strokeWidth="20" strokeLinecap="round" />
                <path d="M136 230C138 216 124 212 105 214V230Z" fill="var(--clay-bubblegum)" />
                <path d="M105 230H136" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
              </g>
              <path
                d="M66 204C64 160 76 136 100 136S136 160 134 204C126 216 74 216 66 204Z"
                fill={FUR}
              />
              <path
                d="M80 202C79 174 86 158 100 158S121 174 120 202C114 209 86 209 80 202Z"
                fill={CREAM}
              />
            </>
          )}

          <g className="lion-head">
            <g className="lion-mane">
              {[0, 1].map((layer) =>
                PAPERS.map((_, i) => (
                  <path
                    key={`${layer}-${i}`}
                    // Two rings of six: the back one longer and half a step round.
                    d={
                      layer === 0
                        ? "M80 60C76 30 86 14 100 8C114 14 124 30 120 60Z"
                        : "M80 62C78 38 88 24 100 19C112 24 122 38 120 62Z"
                    }
                    transform={`rotate(${i * 60 + layer * 30} 100 84)`}
                    fill={PAPERS[(i + layer * 3) % PAPERS.length]}
                    stroke="#462d14"
                    strokeOpacity="0.14"
                    strokeWidth="1.5"
                  />
                )),
              )}
            </g>
            <circle cx="66" cy="58" r="13" fill={FUR} />
            <circle cx="66" cy="58" r="6.5" fill="var(--clay-bubblegum)" />
            <circle cx="134" cy="58" r="13" fill={FUR} />
            <circle cx="134" cy="58" r="6.5" fill="var(--clay-bubblegum)" />
            <path
              d="M58 86C58 58 76 46 100 46S142 58 142 86S124 126 100 126S58 114 58 86Z"
              fill={FUR}
            />

            <g className="lion-eyes">
              <ellipse cx="82" cy="80" rx="9" ry="11" fill="#fff" />
              <ellipse cx="118" cy="80" rx="9" ry="11" fill="#fff" />
              <g className="lion-pupils" fill={INK}>
                <circle cx="83" cy="81" r="6" />
                <circle cx="117" cy="81" r="6" />
                <circle cx="85" cy="78" r="2" fill="#fff" />
                <circle cx="119" cy="78" r="2" fill="#fff" />
              </g>
            </g>
            <circle cx="69" cy="98" r="7" fill="var(--clay-bubblegum)" opacity="0.65" />
            <circle cx="131" cy="98" r="7" fill="var(--clay-bubblegum)" opacity="0.65" />
            <ellipse cx="90" cy="102" rx="13" ry="10" fill={CREAM} />
            <ellipse cx="110" cy="102" rx="13" ry="10" fill={CREAM} />
            <path
              className="lion-smile"
              d="M88 107Q94 114 100 107Q106 114 112 107"
              fill="none"
              stroke={INK}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <g className="lion-mouth">
              <path d="M87 106H113C113 118 107 123 100 123S87 118 87 106Z" fill="#7d1f2d" />
              <path d="M92 116C95 111 105 111 108 116C105 122 95 122 92 116Z" fill="#ff8f9c" />
            </g>
            <path d="M92 92H108C108 98 103 101 100 101S92 98 92 92Z" fill={INK} />

            {/* The site's graduation cap */}
            <path d="M80 42V50C90 57 110 57 120 50V42Z" fill="var(--primary-deep)" />
            <path
              d="M100 22L136 36L100 50L64 36Z"
              fill="var(--primary)"
              stroke="#fff"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <g className="lion-tassel">
              <path d="M130 37V56" stroke="var(--secondary)" strokeWidth="3" />
              <circle cx="130" cy="59" r="4.5" fill="var(--secondary)" />
            </g>
          </g>

          {!headOnly && (
            <>
              <path
                d="M100 138L80 129V149ZM100 138L120 129V149Z"
                fill="var(--clay-mint)"
                stroke="var(--clay-mint)"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              <circle cx="100" cy="139" r="5.5" fill="var(--primary)" />
              <g className="lion-arm-l">
                <path d="M73 158V188" stroke={FUR_DARK} strokeWidth="17" strokeLinecap="round" />
                <circle cx="73" cy="192" r="11" fill={FUR} />
              </g>
              <g className="lion-arm-r">
                <path d="M127 158V188" stroke={FUR_DARK} strokeWidth="17" strokeLinecap="round" />
                <circle cx="127" cy="192" r="11" fill={FUR} />
              </g>
            </>
          )}
        </g>
      </g>
    </svg>
  );
}
