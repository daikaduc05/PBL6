/**
 * The web's motion set (Frontend/src/styles/globals.css, design-system.md §7)
 * rebuilt on Reanimated: same keyframes, durations and easing curves, so a
 * card settles the same way on the phone as in the browser.
 *
 * Every entering animation follows the system "reduce motion" setting
 * (Reanimated's default), and the looping ones stand still under it.
 */
import * as React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  Easing,
  Keyframe,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type EasingFunction,
} from "react-native-reanimated";
import { colors } from "@/lib/theme";

// ---- Easing curves ---------------------------------------------------------------

/** --ease-out-expo */
export const easeOutExpo = Easing.bezier(0.16, 1, 0.3, 1);
/** --ease-spring */
export const easeSpring = Easing.bezier(0.34, 1.56, 0.64, 1);

/** CSS linear(): straight segments between evenly spaced samples. */
function sampled(points: number[]): EasingFunction {
  const last = points.length - 1;
  return (t: number) => {
    "worklet";
    if (t <= 0) return points[0];
    if (t >= 1) return points[last];
    const x = t * last;
    const i = Math.floor(x);
    return points[i] + (points[i + 1] - points[i]) * (x - i);
  };
}

/** --ease-clay: a damped spring, overshoots and settles in one motion. */
export const easeClay = sampled([
  0, 0.057, 0.199, 0.385, 0.581, 0.763, 0.915, 1.031, 1.108, 1.15, 1.163, 1.154, 1.132, 1.102, 1.07, 1.04, 1.015,
  0.996, 0.983, 0.976, 0.973, 0.975, 0.978, 0.983, 0.988, 0.993, 0.997, 1.001, 1.003, 1.004, 1.004, 1.003, 1.002,
  1.001, 1,
]);

/** --ease-bounce-clay: a livelier spring, for things that pop. */
export const easeBounceClay = sampled([
  0, 0.087, 0.3, 0.567, 0.829, 1.044, 1.19, 1.263, 1.272, 1.233, 1.167, 1.092, 1.024, 0.971, 0.938, 0.925, 0.928,
  0.942, 0.961, 0.982, 0.999, 1.012, 1.019, 1.021, 1.019, 1.014, 1.009, 1.003, 0.999, 0.996, 0.994, 0.995, 0.997,
  0.999, 1,
]);

// ---- Entering animations -----------------------------------------------------------

/** animate-fade-in: 200ms. */
export const fadeIn = () =>
  new Keyframe({ 0: { opacity: 0 }, 100: { opacity: 1, easing: easeOutExpo } }).duration(200);

/** animate-rise-in: 280ms, from 10px below at 98%. */
export const riseIn = (delay = 0) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: 10 }, { scale: 0.98 }] },
    100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: easeOutExpo },
  })
    .duration(280)
    .delay(delay);

// Lists stagger 60ms per item, as on the web, but a long list would make the
// last cards wait seconds: past the first screenful they all start together.
const MAX_STAGGER = 8;

/** animate-plop: a sheet laid on the table, dropping the last few millimetres
 * while turning slightly, then settling flat (760ms clay, 240ms fade). */
export const plop = (index = 0) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: -16 }, { rotate: "-4deg" }, { scale: 1.03 }] },
    // 240 of 760ms: the fade runs alongside the start of the drop.
    32: { opacity: 1 },
    100: { opacity: 1, transform: [{ translateY: 0 }, { rotate: "0deg" }, { scale: 1 }], easing: easeClay },
  })
    .duration(760)
    .delay(Math.min(index, MAX_STAGGER) * 60);

/** animate-pop: 640ms bounce from half size. */
export const pop = (delay = 0) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ scale: 0.5 }] },
    100: { opacity: 1, transform: [{ scale: 1 }], easing: easeBounceClay },
  })
    .duration(640)
    .delay(delay);

/** animate-slide-next / animate-slide-prev: 360ms from 40px to the side. */
export const slideIn = (from: "right" | "left") =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateX: from === "right" ? 40 : -40 }] },
    100: { opacity: 1, transform: [{ translateX: 0 }], easing: easeOutExpo },
  }).duration(360);

/** animate-toast-in: 320ms spring from the right. */
export const toastIn = () =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateX: 40 }] },
    100: { opacity: 1, transform: [{ translateX: 0 }], easing: easeSpring },
  }).duration(320);

// ---- Wrappers ------------------------------------------------------------------------

type Props = { children?: React.ReactNode; style?: StyleProp<ViewStyle> };

export function Plop({ index = 0, children, style }: Props & { index?: number }) {
  return (
    <Animated.View entering={plop(index)} style={style}>
      {children}
    </Animated.View>
  );
}

export function RiseIn({ delay = 0, children, style }: Props & { delay?: number }) {
  return (
    <Animated.View entering={riseIn(delay)} style={style}>
      {children}
    </Animated.View>
  );
}

export function Pop({ delay = 0, children, style }: Props & { delay?: number }) {
  return (
    <Animated.View entering={pop(delay)} style={style}>
      {children}
    </Animated.View>
  );
}

/** animate-float: bobs 10px up and back every 5s, keeping its tilt (--r). */
export function Float({
  rotate = 0,
  delay = 0,
  children,
  style,
}: Props & { rotate?: number; delay?: number }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);

  React.useEffect(() => {
    if (reduced) return;
    const half = { duration: 2500, easing: Easing.inOut(Easing.ease) };
    const t = setTimeout(() => {
      y.set(withRepeat(withSequence(withTiming(-10, half), withTiming(0, half)), -1));
    }, delay);
    return () => clearTimeout(t);
  }, [reduced, delay, y]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: y.get() }, { rotate: `${rotate}deg` }],
  }));

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

// ---- Triggered effects -----------------------------------------------------------

/** animate-shake (360ms): call `shake()` when a form is refused. */
export function useShake() {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const shake = React.useCallback(() => {
    if (reduced) return;
    const step = { duration: 72, easing: Easing.inOut(Easing.ease) };
    x.set(
      withSequence(
        withTiming(-6, step),
        withTiming(6, step),
        withTiming(-6, step),
        withTiming(6, step),
        withTiming(0, step),
      ),
    );
  }, [reduced, x]);
  return { style, shake };
}

/** Shakes its content each time `trigger` changes; bump a counter on a refused form. */
export function Shake({ trigger, children, style }: Props & { trigger: number }) {
  const { style: shakeStyle, shake } = useShake();
  React.useEffect(() => {
    if (trigger > 0) shake();
  }, [trigger, shake]);
  return <Animated.View style={[style, shakeStyle]}>{children}</Animated.View>;
}

/** animate-wiggle (420ms): rocks ±8° about its top edge, as the bell does. */
export function Wiggle({ trigger, children, style }: Props & { trigger: unknown }) {
  const reduced = useReducedMotion();
  const r = useSharedValue(0);
  const first = React.useRef(true);

  React.useEffect(() => {
    // The bell rings when something new arrives, not when the screen opens.
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced) return;
    const q = { duration: 105, easing: Easing.inOut(Easing.ease) };
    r.set(withSequence(withTiming(-8, q), withTiming(0, q), withTiming(8, q), withTiming(0, q)));
  }, [trigger, reduced, r]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ rotate: `${r.get()}deg` }],
    transformOrigin: "top",
  }));

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** A one-off wiggle when the element appears (the error state's icon). */
export function WiggleOnMount({ children, style }: Props) {
  const reduced = useReducedMotion();
  const r = useSharedValue(0);
  React.useEffect(() => {
    if (reduced) return;
    const q = { duration: 105, easing: Easing.inOut(Easing.ease) };
    r.set(withSequence(withTiming(-8, q), withTiming(0, q), withTiming(8, q), withTiming(0, q)));
  }, [reduced, r]);
  const animated = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.get()}deg` }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Re-runs animate-pop each time `trigger` changes (the favourite heart). */
export function PopOnChange({ trigger, children, style }: Props & { trigger: unknown }) {
  const reduced = useReducedMotion();
  const s = useSharedValue(1);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced) return;
    s.set(0.5);
    s.set(withTiming(1, { duration: 640, easing: easeBounceClay }));
  }, [trigger, reduced, s]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: s.get() }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** animate-slide-next / -prev wrapper: give it a `key` per step so each new
 * step enters from the side it came from. */
export function SlideIn({ from, children, style }: Props & { from: "right" | "left" }) {
  return (
    <Animated.View entering={slideIn(from)} style={style}>
      {children}
    </Animated.View>
  );
}

/** Counts up to `to` once on an ease-out cubic, like the web score (900ms). */
export function useCountUp(to: number, ms = 900) {
  const reduced = useReducedMotion();
  const [value, setValue] = React.useState(0);
  React.useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / ms);
      setValue(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, reduced]);
  // Reduced motion: show the final score at once, no count.
  return reduced ? to : value;
}

// Clay crumbs flung out of the score when a quiz is passed (quiz-result.tsx).
// The phone is narrower than the web card, so the spread is 80% of the web's.
const CRUMBS: { x: number; y: number; color: string; size: number; round: boolean; rotate: number }[] = [
  { x: -150, y: -90, color: colors.secondary, size: 20, round: true, rotate: 0 },
  { x: 140, y: -110, color: colors.bubblegum, size: 24, round: false, rotate: 12 },
  { x: -180, y: 30, color: colors.mint, size: 16, round: true, rotate: 0 },
  { x: 175, y: 20, color: colors.sky, size: 20, round: false, rotate: -12 },
  { x: -90, y: -140, color: colors.tangerine, size: 16, round: false, rotate: 0 },
  { x: 80, y: -150, color: colors.secondary, size: 16, round: false, rotate: 45 },
  { x: -120, y: 110, color: colors.sky, size: 12, round: true, rotate: 0 },
  { x: 120, y: 105, color: colors.mint, size: 20, round: false, rotate: 6 },
];

function crumb(x: number, y: number, rotate: number, i: number) {
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: `${rotate}deg` }, { scale: 0.3 }] },
    30: { opacity: 1 },
    100: {
      opacity: 1,
      transform: [{ translateX: x * 0.8 }, { translateY: y * 0.8 }, { rotate: `${rotate}deg` }, { scale: 1 }],
      easing: easeOutExpo,
    },
  })
    .duration(900)
    .delay(150 + i * 30);
}

/** Place inside a positioned parent: crumbs start at its centre and stay where they land. */
export function CrumbBurst() {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <>
      {CRUMBS.map((c, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          entering={crumb(c.x, c.y, c.rotate, i)}
          style={{
            position: "absolute",
            left: "50%",
            top: 48,
            width: c.size,
            height: c.size,
            marginLeft: -c.size / 2,
            borderRadius: c.round ? c.size / 2 : 7,
            backgroundColor: c.color,
            transform: [{ translateX: c.x * 0.8 }, { translateY: c.y * 0.8 }, { rotate: `${c.rotate}deg` }],
          }}
        />
      ))}
    </>
  );
}
