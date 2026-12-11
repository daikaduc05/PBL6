// Tokens from Design/tailwind.config.mobile.js (light theme).
export const colors = {
  primary: "#4f46e5",
  primaryForeground: "#ffffff",
  primarySoft: "#eef2ff",
  secondary: "#f59e0b",
  secondarySoft: "#fef3c7",
  success: "#16a34a",
  successSoft: "#dcfce7",
  danger: "#dc2626",
  dangerSoft: "#fee2e2",
  warning: "#d97706",
  warningSoft: "#fef3c7",
  info: "#0284c7",
  background: "#ffffff",
  surface: "#f8fafc",
  surface2: "#f1f5f9",
  border: "#e2e8f0",
  text: "#0f172a",
  textMuted: "#64748b",
};

export const radius = { sm: 6, md: 10, lg: 16, full: 9999 };
export const space = (n: number) => n * 4;

export const LEVEL_LABEL: Record<string, { label: string; color: string; bg: string }> = {
  easy: { label: "Cơ bản", color: colors.success, bg: colors.successSoft },
  medium: { label: "Trung bình", color: colors.warning, bg: colors.warningSoft },
  hard: { label: "Nâng cao", color: colors.danger, bg: colors.dangerSoft },
};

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
