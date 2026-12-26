import type { TextStyle, ViewStyle } from "react-native";

// Tokens from Frontend/src/styles/globals.css (light theme), the web's
// "cut-paper" look: violet paper for the shell and primary actions, sunshine
// yellow only for VIP / reward, mint · tangerine · bubblegum for lesson
// levels, all laid on a cream notebook page.
export const colors = {
  primary: "#6247e0",
  primaryHover: "#5338cc",
  primaryDeep: "#3f2aa8",
  primaryForeground: "#ffffff",
  primarySoft: "#ece8fc",

  secondary: "#ffc93c",
  secondaryForeground: "#3a2800",
  secondarySoft: "#ffe08a",

  mint: "#2fb894",
  tangerine: "#f9813a",
  bubblegum: "#f26aa5",
  sky: "#3f9be8",

  success: "#11865f",
  successSoft: "#dcf1e9",
  danger: "#d6343d",
  dangerSoft: "#fae3e4",
  warning: "#b86200",
  warningSoft: "#f6e7d6",
  info: "#1f6fc4",
  infoSoft: "#e0ecf8",

  background: "#fbf8f0",
  surface: "#fffcf5",
  surface2: "#f2eadb",
  border: "#e3d7c2",
  text: "#262036",
  textMuted: "#6a5f52",

  // Vở ô ly rules, as on the web page background.
  ruleSquare: "rgba(98, 71, 224, 0.13)",
};

// Scissor-cut corners: just softened, never pillowy.
export const radius = { sm: 5, md: 7, lg: 10, xl: 14, full: 9999 };
export const space = (n: number) => n * 4;

export const fonts = {
  body: "Nunito_500Medium",
  bodyBold: "Nunito_700Bold",
  bodyHeavy: "Nunito_800ExtraBold",
  display: "Baloo2_700Bold",
  displayHeavy: "Baloo2_800ExtraBold",
};

// Paper elevation: a crisp contact edge plus a soft, warm shadow below.
export const shadow: Record<"sm" | "md" | "fill" | "primary", ViewStyle> = {
  sm: {
    shadowColor: "#462d14",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 5,
    elevation: 2,
  },
  md: {
    shadowColor: "#462d14",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  // A piece of coloured paper (button, chip, tile).
  fill: {
    shadowColor: "#462d14",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  primary: {
    shadowColor: "#28146e",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 7,
  },
};

/** Violet paper bar with white display type, like the web header. */
export const shellHeader = {
  headerStyle: { backgroundColor: colors.primary },
  headerTintColor: colors.primaryForeground,
  headerTitleStyle: { fontFamily: fonts.display, fontSize: 20, color: colors.primaryForeground },
  headerShadowVisible: false,
} as const;

// Type scale from design-system.md §3, sized for a phone.
export const type: Record<"display" | "h1" | "h2" | "h3" | "bodyLg" | "body" | "bodySm" | "caption", TextStyle> = {
  display: { fontFamily: fonts.displayHeavy, fontSize: 40, lineHeight: 44, letterSpacing: -0.6 },
  h1: { fontFamily: fonts.displayHeavy, fontSize: 30, lineHeight: 36, letterSpacing: -0.4 },
  h2: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.2 },
  h3: { fontFamily: fonts.display, fontSize: 19, lineHeight: 25 },
  bodyLg: { fontFamily: fonts.body, fontSize: 18, lineHeight: 28 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  bodySm: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16 },
};

/** Each level owns a paper colour (mint → tangerine → bubblegum) and is always
 * shown with its label and 1–3 pips, so colour is never the only signal. */
export const LEVELS: Record<string, { label: string; clay: string; color: string; bg: string; pips: number }> = {
  easy: { label: "Cơ bản", clay: colors.mint, color: colors.success, bg: colors.successSoft, pips: 1 },
  medium: {
    label: "Trung bình",
    clay: colors.tangerine,
    color: colors.warning,
    bg: colors.warningSoft,
    pips: 2,
  },
  hard: { label: "Nâng cao", clay: colors.bubblegum, color: colors.danger, bg: colors.dangerSoft, pips: 3 },
};

export function levelInfo(level: string) {
  return (
    LEVELS[level] ?? {
      label: level,
      clay: colors.surface2,
      color: colors.textMuted,
      bg: colors.surface2,
      pips: 0,
    }
  );
}

/** Kept for screens that only need the text colours of a level. */
export const LEVEL_LABEL = LEVELS;

export function formatDate(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())} ${formatDate(iso)}`;
}

export function formatVnd(amount: number | string): string {
  // Manual grouping: Intl support differs between Hermes builds.
  return `${String(Math.round(Number(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}đ`;
}
