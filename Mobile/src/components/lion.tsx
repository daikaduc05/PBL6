// Leo, the study coach's paper-cut lion: the same drawing as
// Frontend/src/components/coach/lion.tsx. On the web, CSS swings each joint;
// here each joint is its own layer that Reanimated turns about the same
// point, so a mood is again just a set of angles.
import * as React from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Ellipse, G, Path, Text as SvgText } from "react-native-svg";
import { colors } from "@/lib/theme";

export type LionMood = "idle" | "dance" | "think";

const PAPERS = [colors.bubblegum, colors.tangerine, colors.secondary, colors.mint, colors.sky, colors.primary];
const FUR = "#ffb52e";
const FUR_DARK = "#f0982a";
const CREAM = "#fff3d6";
const INK = "#3a2412";
const W = 200;
const H = 240;

type Joint = "head" | "tail" | "tassel" | "armL" | "armR" | "legL" | "legR";
/** Rest angle r, swing a either side, over n beats each way (as the CSS). */
type Swing = { r: number; a: number; n: number };
const BASE: Record<Joint, Swing> = {
  head: { r: 0, a: 2, n: 4 },
  tail: { r: 0, a: 9, n: 2 },
  tassel: { r: 0, a: 14, n: 2 },
  armL: { r: 24, a: 4, n: 4 },
  armR: { r: -24, a: 4, n: 4 },
  legL: { r: 0, a: 0, n: 4 },
  legR: { r: 0, a: 0, n: 4 },
};
const TALKING: Partial<Record<Joint, Swing>> = {
  head: { r: 0, a: 5, n: 1.5 },
  armR: { r: -115, a: 18, n: 1 },
};
const THINK: Partial<Record<Joint, Swing>> = {
  head: { r: 8, a: 3, n: 4 },
  armR: { r: 152, a: 5, n: 1 },
};
const DANCE: Partial<Record<Joint, Swing>> = {
  head: { r: 0, a: 11, n: 1 },
  tail: { r: 0, a: 24, n: 0.5 },
  tassel: { r: 0, a: 38, n: 1 },
  armL: { r: 118, a: 38, n: 1 },
  armR: { r: -118, a: 38, n: 1 },
  legL: { r: 6, a: 15, n: 1 },
  legR: { r: -6, a: 15, n: 1 },
};

function swings(mood: LionMood, talking: boolean): Record<Joint, Swing> {
  if (mood === "dance") return { ...BASE, ...DANCE };
  // Talking outranks thinking, as the web's selectors do.
  if (talking) return { ...BASE, ...(mood === "think" ? THINK : {}), ...TALKING };
  if (mood === "think") return { ...BASE, ...THINK };
  return BASE;
}

/** Eased back and forth: -1 → 1 over `n` beats, then back. */
function wave(t: number, n: number, beat: number) {
  "worklet";
  return -Math.cos((Math.PI * t) / (n * beat));
}

function useSwing(clock: SharedValue<number>, s: Swing, beat: number, amp: number) {
  const { r, a, n } = s;
  return useAnimatedStyle(() => ({
    transform: [{ rotate: `${r + a * amp * wave(clock.value, n, beat)}deg` }],
  }));
}

/** A full-size layer whose transforms turn about (ox, oy) in drawing units. */
function Layer({
  k,
  origin,
  style,
  children,
}: {
  k: number;
  origin: [number, number];
  style?: React.ComponentProps<typeof Animated.View>["style"];
  children: React.ReactNode;
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", left: 0, top: 0, width: W * k, height: H * k },
        { transformOrigin: [origin[0] * k, origin[1] * k, 0] },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}

function Art({ k, children }: { k: number; children: React.ReactNode }) {
  return (
    <Svg width={W * k} height={H * k} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute" }}>
      {children}
    </Svg>
  );
}

/** Purely decorative: whatever Leo "says" is real text next to him. `size` is
 * his height; `headOnly` crops to the head so the face still reads at icon
 * size. */
export function Lion({
  mood = "idle",
  talking = false,
  headOnly = false,
  size,
  style,
}: {
  mood?: LionMood;
  talking?: boolean;
  headOnly?: boolean;
  size: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  // Reduced motion gets a gentle version rather than a frozen one.
  const beat = reduced ? 1100 : 420;
  const amp = reduced ? 0.3 : 1;
  const k = headOnly ? size / 150 : size / H;
  const sw = swings(mood, talking);
  const dancing = mood === "dance";

  const clock = useSharedValue(0);
  useFrameCallback((frame) => {
    clock.value = frame.timeSinceFirstFrame;
  });

  const head = useSwing(clock, sw.head, beat, amp);
  const tail = useSwing(clock, sw.tail, beat, amp);
  const tassel = useSwing(clock, sw.tassel, beat, amp);
  const armL = useSwing(clock, sw.armL, beat, amp);
  const armR = useSwing(clock, sw.armR, beat, amp);
  const legL = useSwing(clock, sw.legL, beat, amp);
  const legR = useSwing(clock, sw.legR, beat, amp);

  const sway = dancing ? 9 : 0;
  const lift = dancing ? 13 : 3;
  const hopN = dancing ? 1 : 4;
  const hop = useAnimatedStyle(() => {
    // 0 → 1 → 0: side to side, up in the middle of each step.
    const p = (1 + wave(clock.value, hopN, beat)) / 2;
    return {
      transform: [
        { translateX: sway * (2 * p - 1) * amp * k },
        { translateY: -lift * Math.sin(Math.PI * p) * amp * k },
      ],
    };
  });
  const mane = useAnimatedStyle(() => ({
    transform: [{ rotate: dancing && !reduced ? `${((clock.value / (14 * beat)) % 1) * 360}deg` : "0deg" }],
  }));
  const eyes = useAnimatedStyle(() => {
    const p = (clock.value % 4200) / 4200;
    return { transform: [{ scaleY: p > 0.92 && p < 1 ? 1 - 0.92 * Math.sin(((p - 0.92) / 0.08) * Math.PI) : 1 }] };
  });
  const mouth = useAnimatedStyle(() => {
    const p = (clock.value % (1.3 * beat)) / (1.3 * beat);
    // 0.2 → 1 → 0.45 → 0.85 → 0.2, as the web's lion-talk keyframes.
    const stops = [0.2, 1, 0.45, 0.85, 0.2];
    const i = Math.min(3, Math.floor(p * 4));
    const f = p * 4 - i;
    return { transform: [{ scaleY: stops[i]! + (stops[i + 1]! - stops[i]!) * f }] };
  });
  const note0 = useNote(clock, beat, 0, k);
  const note1 = useNote(clock, beat, 1, k);
  const note2 = useNote(clock, beat, 2, k);

  const lookUp = mood === "think" && !talking ? { dx: 2, dy: -4 } : { dx: 0, dy: 0 };

  const figure = (
    <View style={{ width: W * k, height: H * k }}>
      {!headOnly && (
        <>
          <Art k={k}>
            <Ellipse cx="100" cy="230" rx="50" ry="6" fill="#462d14" opacity={0.18} />
          </Art>
          {dancing && (
            <>
              <Layer k={k} origin={[0, 0]} style={note0}>
                <Art k={k}>
                  <SvgText x="6" y="92" fill={colors.bubblegum} fontSize="26" fontWeight="800">
                    ♪
                  </SvgText>
                </Art>
              </Layer>
              <Layer k={k} origin={[0, 0]} style={note1}>
                <Art k={k}>
                  <SvgText x="176" y="80" fill={colors.sky} fontSize="26" fontWeight="800">
                    ♫
                  </SvgText>
                </Art>
              </Layer>
              <Layer k={k} origin={[0, 0]} style={note2}>
                <Art k={k}>
                  <SvgText x="166" y="150" fill={colors.mint} fontSize="26" fontWeight="800">
                    ♪
                  </SvgText>
                </Art>
              </Layer>
            </>
          )}
        </>
      )}

      <Layer k={k} origin={[100, 120]} style={hop}>
        {!headOnly && (
          <>
            <Layer k={k} origin={[128, 200]} style={tail}>
              <Art k={k}>
                <Path
                  d="M128 200 C160 204 172 184 164 162"
                  fill="none"
                  stroke={FUR_DARK}
                  strokeWidth="9"
                  strokeLinecap="round"
                />
                <Path d="M164 168 C148 156 156 140 166 132 C178 142 182 158 164 168Z" fill={colors.bubblegum} />
                <Path d="M165 166 C158 156 160 148 166 142 C172 150 172 158 165 166Z" fill={colors.secondary} />
              </Art>
            </Layer>
            <Layer k={k} origin={[84, 192]} style={legL}>
              <Art k={k}>
                <Path d="M84 190V218" stroke={FUR_DARK} strokeWidth="20" strokeLinecap="round" />
                <Path d="M64 230C62 216 76 212 95 214V230Z" fill={colors.sky} />
                <Path d="M64 230H95" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
              </Art>
            </Layer>
            <Layer k={k} origin={[116, 192]} style={legR}>
              <Art k={k}>
                <Path d="M116 190V218" stroke={FUR_DARK} strokeWidth="20" strokeLinecap="round" />
                <Path d="M136 230C138 216 124 212 105 214V230Z" fill={colors.bubblegum} />
                <Path d="M105 230H136" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
              </Art>
            </Layer>
            <Art k={k}>
              <Path d="M66 204C64 160 76 136 100 136S136 160 134 204C126 216 74 216 66 204Z" fill={FUR} />
              <Path d="M80 202C79 174 86 158 100 158S121 174 120 202C114 209 86 209 80 202Z" fill={CREAM} />
            </Art>
          </>
        )}

        <Layer k={k} origin={[100, 126]} style={head}>
          <Layer k={k} origin={[100, 84]} style={mane}>
            <Art k={k}>
              {[0, 1].map((layer) =>
                PAPERS.map((_, i) => (
                  <Path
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
                    strokeOpacity={0.14}
                    strokeWidth="1.5"
                  />
                )),
              )}
            </Art>
          </Layer>
          <Art k={k}>
            <Circle cx="66" cy="58" r="13" fill={FUR} />
            <Circle cx="66" cy="58" r="6.5" fill={colors.bubblegum} />
            <Circle cx="134" cy="58" r="13" fill={FUR} />
            <Circle cx="134" cy="58" r="6.5" fill={colors.bubblegum} />
            <Path d="M58 86C58 58 76 46 100 46S142 58 142 86S124 126 100 126S58 114 58 86Z" fill={FUR} />
          </Art>
          <Layer k={k} origin={[100, 80]} style={eyes}>
            <Art k={k}>
              <Ellipse cx="82" cy="80" rx="9" ry="11" fill="#fff" />
              <Ellipse cx="118" cy="80" rx="9" ry="11" fill="#fff" />
              <G fill={INK} transform={`translate(${lookUp.dx} ${lookUp.dy})`}>
                <Circle cx="83" cy="81" r="6" />
                <Circle cx="117" cy="81" r="6" />
                <Circle cx="85" cy="78" r="2" fill="#fff" />
                <Circle cx="119" cy="78" r="2" fill="#fff" />
              </G>
            </Art>
          </Layer>
          <Art k={k}>
            <Circle cx="69" cy="98" r="7" fill={colors.bubblegum} opacity={0.65} />
            <Circle cx="131" cy="98" r="7" fill={colors.bubblegum} opacity={0.65} />
            <Ellipse cx="90" cy="102" rx="13" ry="10" fill={CREAM} />
            <Ellipse cx="110" cy="102" rx="13" ry="10" fill={CREAM} />
            {!talking && (
              <Path
                d="M88 107Q94 114 100 107Q106 114 112 107"
                fill="none"
                stroke={INK}
                strokeWidth="3"
                strokeLinecap="round"
              />
            )}
          </Art>
          {talking && (
            <Layer k={k} origin={[100, 106]} style={mouth}>
              <Art k={k}>
                <Path d="M87 106H113C113 118 107 123 100 123S87 118 87 106Z" fill="#7d1f2d" />
                <Path d="M92 116C95 111 105 111 108 116C105 122 95 122 92 116Z" fill="#ff8f9c" />
              </Art>
            </Layer>
          )}
          <Art k={k}>
            <Path d="M92 92H108C108 98 103 101 100 101S92 98 92 92Z" fill={INK} />
            {/* The site's graduation cap */}
            <Path d="M80 42V50C90 57 110 57 120 50V42Z" fill={colors.primaryDeep} />
            <Path
              d="M100 22L136 36L100 50L64 36Z"
              fill={colors.primary}
              stroke="#fff"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </Art>
          <Layer k={k} origin={[130, 37]} style={tassel}>
            <Art k={k}>
              <Path d="M130 37V56" stroke={colors.secondary} strokeWidth="3" />
              <Circle cx="130" cy="59" r="4.5" fill={colors.secondary} />
            </Art>
          </Layer>
        </Layer>

        {!headOnly && (
          <>
            <Art k={k}>
              <Path
                d="M100 138L80 129V149ZM100 138L120 129V149Z"
                fill={colors.mint}
                stroke={colors.mint}
                strokeWidth="4"
                strokeLinejoin="round"
              />
              <Circle cx="100" cy="139" r="5.5" fill={colors.primary} />
            </Art>
            <Layer k={k} origin={[73, 156]} style={armL}>
              <Art k={k}>
                <Path d="M73 158V188" stroke={FUR_DARK} strokeWidth="17" strokeLinecap="round" />
                <Circle cx="73" cy="192" r="11" fill={FUR} />
              </Art>
            </Layer>
            <Layer k={k} origin={[127, 156]} style={armR}>
              <Art k={k}>
                <Path d="M127 158V188" stroke={FUR_DARK} strokeWidth="17" strokeLinecap="round" />
                <Circle cx="127" cy="192" r="11" fill={FUR} />
              </Art>
            </Layer>
          </>
        )}
      </Layer>
    </View>
  );

  if (!headOnly) {
    return (
      <View style={[{ width: W * k, height: H * k }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {figure}
      </View>
    );
  }
  // The web's viewBox "0 0 150 150" with the drawing moved by (-25, -10).
  return (
    <View
      style={[{ width: size, height: size, overflow: "hidden" }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={{ position: "absolute", left: -25 * k, top: -10 * k }}>{figure}</View>
    </View>
  );
}

/** A music note that floats up and fades, one beat apart from the next. */
function useNote(clock: SharedValue<number>, beat: number, index: number, k: number) {
  return useAnimatedStyle(() => {
    const period = 3 * beat;
    const p = (((clock.value + index * beat) % period) + period) % period / period;
    return {
      opacity: p < 0.4 ? p / 0.4 : 1 - (p - 0.4) / 0.6,
      transform: [{ translateY: (16 - 42 * p) * k }],
    };
  });
}
