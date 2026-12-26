import Ionicons from "@expo/vector-icons/Ionicons";
import * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Float, RiseIn, WiggleOnMount } from "@/components/motion";
import { colors, fonts, radius, shadow, space, type } from "@/lib/theme";

type IconName = keyof typeof Ionicons.glyphMap;

// ---- Notebook page ---------------------------------------------------------

/** The web's page background: a Vietnamese "vở ô ly" notebook, 32px squares
 * ruled in faint violet. Fixed behind the screen's scrolling content. */
export function Page({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const step = 32;
  return (
    <View
      style={[styles.page, style]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: Math.ceil(size.w / step) }, (_, i) => (
          <View key={`v${i}`} style={[styles.ruleV, { left: (i + 1) * step }]} />
        ))}
        {Array.from({ length: Math.ceil(size.h / step) }, (_, i) => (
          <View key={`h${i}`} style={[styles.ruleH, { top: (i + 1) * step }]} />
        ))}
      </View>
      {children}
    </View>
  );
}

/** One h1 per screen with its supporting line, as on every web page. */
export function PageHeader({
  title,
  description,
  right,
}: {
  title: string;
  description?: string;
  right?: React.ReactNode;
}) {
  return (
    <RiseIn style={{ gap: space(1.5) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <Text style={[styles.h1, { flex: 1 }]}>{title}</Text>
        {right}
      </View>
      {description ? <Text style={styles.lead}>{description}</Text> : null}
    </RiseIn>
  );
}

/** The violet logo tile (turned a little, like a cut-out) and wordmark. */
export function Logo({ compact }: { compact?: boolean }) {
  const tile = compact ? 40 : 52;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
      <View
        style={[
          {
            width: tile,
            height: tile,
            borderRadius: radius.md,
            backgroundColor: colors.primary,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ rotate: "-6deg" }],
          },
          shadow.fill,
        ]}
      >
        <Ionicons name="school" size={compact ? 22 : 28} color={colors.primaryForeground} />
      </View>
      <Text style={{ fontFamily: fonts.displayHeavy, fontSize: compact ? 20 : 26, color: colors.text }}>
        English Self-Study
      </Text>
    </View>
  );
}

// ---- Buttons ----------------------------------------------------------------

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "success" | "vip";

const VARIANTS: Record<Variant, { bg: string; fg: string; border: string; raised: boolean }> = {
  primary: { bg: colors.primary, fg: colors.primaryForeground, border: colors.primary, raised: true },
  secondary: { bg: colors.secondary, fg: colors.secondaryForeground, border: colors.secondary, raised: true },
  vip: { bg: colors.secondary, fg: colors.secondaryForeground, border: colors.secondary, raised: true },
  outline: { bg: colors.surface, fg: colors.text, border: colors.border, raised: false },
  ghost: { bg: "transparent", fg: colors.primary, border: "transparent", raised: false },
  danger: { bg: colors.danger, fg: "#ffffff", border: colors.danger, raised: true },
  success: { bg: colors.success, fg: "#ffffff", border: colors.success, raised: true },
};

/** A paper piece: it lies on the table with a soft shadow and presses flat. */
export function Button({
  title,
  onPress,
  variant = "primary",
  loading,
  disabled,
  icon,
  iconRight,
  size = "md",
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  size?: "sm" | "md" | "lg";
  style?: StyleProp<ViewStyle>;
}) {
  const v = VARIANTS[variant];
  const off = disabled || loading;
  const height = { sm: 40, md: 48, lg: 56 }[size];
  const fontSize = { sm: 15, md: 17, lg: 18 }[size];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        styles.btn,
        { minHeight: height, backgroundColor: v.bg, borderColor: v.border },
        variant === "outline" && { borderWidth: 2 },
        v.raised && !pressed && shadow.fill,
        variant === "outline" && !pressed && shadow.sm,
        pressed && !off && { transform: [{ translateY: 1 }] },
        off && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={fontSize + 2} color={v.fg} /> : null}
          <Text style={[styles.btnText, { color: v.fg, fontSize }]}>{title}</Text>
          {iconRight ? <Ionicons name={iconRight} size={fontSize + 2} color={v.fg} /> : null}
        </>
      )}
    </Pressable>
  );
}

// ---- Form -------------------------------------------------------------------

export function Field({ label, error, style, ...props }: TextInputProps & { label: string; error?: string }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ gap: space(1.5) }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          styles.input,
          focused && { borderColor: colors.primary },
          error ? { borderColor: colors.danger } : null,
          style,
        ]}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (s: string) => void;
  placeholder: string;
}) {
  return (
    <View style={[styles.search, shadow.sm]}>
      <Ionicons name="search" size={20} color={colors.primary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        style={styles.searchInput}
        returnKeyType="search"
        accessibilityLabel={placeholder}
      />
      {value ? (
        <Pressable onPress={() => onChangeText("")} hitSlop={10} accessibilityLabel="Xoá từ khoá">
          <Ionicons name="close-circle" size={20} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

// ---- Surfaces ---------------------------------------------------------------

/** A fresh sheet of paper: no border, elevation declared once by its shadow. */
export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, shadow.sm, style]}>{children}</View>;
}

export function Badge({ label, color, bg, icon }: { label: string; color: string; bg: string; icon?: IconName }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={13} color={color} /> : null}
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

/** design-system.md §8: the VIP badge is the reward colour plus a crown. */
export function VipBadge() {
  return (
    <View style={[styles.badge, { backgroundColor: colors.secondary }, shadow.fill]}>
      <Ionicons name="trophy" size={12} color={colors.secondaryForeground} />
      <Text style={[styles.badgeText, { color: colors.secondaryForeground, fontFamily: fonts.bodyHeavy }]}>VIP</Text>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  dot,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  /** Level chips carry their level's colour as a dot, and as their fill when chosen. */
  dot?: string;
}) {
  const fill = active ? (dot ?? colors.primary) : colors.surface;
  const fg = active && !dot ? colors.primaryForeground : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: fill },
        active ? shadow.fill : shadow.sm,
        pressed && { transform: [{ translateY: 1 }] },
      ]}
    >
      {dot ? (
        <View
          style={{
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: active ? "rgba(38,32,54,0.8)" : dot,
          }}
        />
      ) : null}
      <Text style={{ color: fg, fontSize: 15, fontFamily: fonts.display }}>{label}</Text>
    </Pressable>
  );
}

// ---- States -----------------------------------------------------------------

export function Loading({ text = "Đang tải..." }: { text?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={[styles.h3, { color: colors.textMuted }]}>{text}</Text>
    </View>
  );
}

/** A coloured paper tile holding the state's icon, turned like a cut-out. */
function StateTile({ icon, bg, rotate = "-6deg" }: { icon: IconName; bg: string; rotate?: string }) {
  return (
    <View
      style={[
        {
          width: 76,
          height: 76,
          borderRadius: radius.lg,
          backgroundColor: bg,
          alignItems: "center",
          justifyContent: "center",
          transform: [{ rotate }],
        },
        shadow.fill,
      ]}
    >
      <Ionicons name={icon} size={38} color="#ffffff" />
    </View>
  );
}

export function ErrorView({
  message,
  title = "Không tải được dữ liệu",
  onRetry,
}: {
  message: string;
  title?: string;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.center} accessibilityRole="alert">
      <WiggleOnMount>
        <StateTile icon="warning" bg={colors.danger} rotate="0deg" />
      </WiggleOnMount>
      <Text style={[styles.h2, { textAlign: "center" }]}>{title}</Text>
      <Text style={[styles.muted, { textAlign: "center" }]}>{message}</Text>
      {onRetry ? <Button title="Thử lại" icon="refresh" variant="outline" onPress={onRetry} /> : null}
    </View>
  );
}

export function Empty({
  title,
  hint,
  icon = "book",
  action,
}: {
  title: string;
  hint?: string;
  icon?: IconName;
  action?: React.ReactNode;
}) {
  return (
    <View style={[styles.center, styles.emptyBox]}>
      {/* Floats with its tilt, like the web's empty state (animate-float, --r:-6deg). */}
      <Float rotate={-6}>
        <StateTile icon={icon} bg={colors.primary} rotate="0deg" />
      </Float>
      <Text style={[styles.h2, { textAlign: "center" }]}>{title}</Text>
      {hint ? <Text style={[styles.muted, { textAlign: "center" }]}>{hint}</Text> : null}
      {action}
    </View>
  );
}

export function Banner({ text, tone }: { text: string; tone: "error" | "success" | "info" }) {
  const map = {
    error: { bg: colors.dangerSoft, fg: colors.danger, icon: "alert-circle" as const },
    success: { bg: colors.successSoft, fg: colors.success, icon: "checkmark-circle" as const },
    info: { bg: colors.primarySoft, fg: colors.primary, icon: "information-circle" as const },
  }[tone];
  return (
    <View style={[styles.banner, { backgroundColor: map.bg }]}>
      <Ionicons name={map.icon} size={20} color={map.fg} />
      <Text style={{ color: map.fg, fontSize: 15, fontFamily: fonts.bodyBold, flex: 1 }}>{text}</Text>
    </View>
  );
}

/** A big number on coloured paper (progress overview). */
export function StatTile({
  icon,
  label,
  value,
  suffix,
  bg,
  fg,
}: {
  icon: IconName;
  label: string;
  value: number | string;
  suffix?: string;
  bg: string;
  fg: string;
}) {
  return (
    <View style={[styles.stat, { backgroundColor: bg }, shadow.fill]}>
      <View style={styles.statDisc} />
      <Ionicons name={icon} size={26} color={fg} />
      {/* Three tiles share a phone-width row, so "100/100" must shrink rather than wrap. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        style={{ fontFamily: fonts.displayHeavy, fontSize: 34, lineHeight: 38, color: fg, marginTop: space(2) }}
      >
        {value}
        {suffix ? <Text style={{ fontSize: 18, opacity: 0.7 }}>{suffix}</Text> : null}
      </Text>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 17, color: fg, opacity: 0.9 }}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value, color = colors.primary }: { value: number; color?: string }) {
  return (
    <View style={styles.track}>
      <View
        style={[styles.trackFill, { width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color }]}
      />
    </View>
  );
}

const textBase: TextStyle = { color: colors.text };

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background, overflow: "hidden" },
  ruleV: { position: "absolute", top: 0, bottom: 0, width: 1, backgroundColor: colors.ruleSquare },
  ruleH: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: colors.ruleSquare },
  screen: { flex: 1, backgroundColor: "transparent" },
  content: { padding: space(4), paddingBottom: space(8), gap: space(4) },
  display: { ...type.display, ...textBase },
  h1: { ...type.h1, ...textBase },
  h2: { ...type.h2, ...textBase },
  h3: { ...type.h3, ...textBase },
  lead: { ...type.bodyLg, color: colors.textMuted },
  body: { ...type.body, ...textBase },
  muted: { ...type.bodySm, color: colors.textMuted },
  caption: { ...type.caption, color: colors.textMuted },
  label: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.text },
  input: {
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space(3.5),
    paddingVertical: space(3),
    fontSize: 16,
    fontFamily: fonts.body,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2.5),
    minHeight: 52,
    paddingHorizontal: space(4),
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, paddingVertical: space(3), fontSize: 16, fontFamily: fonts.body, color: colors.text },
  errorText: { fontSize: 13, fontFamily: fonts.bodyBold, color: colors.danger },
  btn: {
    flexDirection: "row",
    gap: space(2),
    borderRadius: radius.md,
    borderWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space(5),
  },
  btnText: { fontFamily: fonts.display, lineHeight: 22 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space(4),
    gap: space(2),
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.full,
    paddingHorizontal: space(3),
    paddingVertical: space(1),
    alignSelf: "flex-start",
  },
  badgeText: { fontSize: 12, fontFamily: fonts.bodyBold },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space(6), gap: space(4) },
  emptyBox: {
    flexGrow: 1,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(98, 71, 224, 0.25)",
    borderRadius: radius.xl,
    backgroundColor: "rgba(255, 252, 245, 0.6)",
  },
  banner: { flexDirection: "row", alignItems: "center", gap: space(2), borderRadius: radius.md, padding: space(3) },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    height: 44,
    borderRadius: radius.full,
    paddingHorizontal: space(4.5),
  },
  stat: { flex: 1, borderRadius: radius.xl, padding: space(4), overflow: "hidden", minHeight: 132 },
  statDisc: {
    position: "absolute",
    right: -22,
    top: -22,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  track: { height: 12, borderRadius: radius.full, backgroundColor: colors.surface2, overflow: "hidden" },
  trackFill: { height: 12, borderRadius: radius.full },
});
