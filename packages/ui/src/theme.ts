import type { ResolvedTheme } from "./tokens";

export type ThemeMode = ResolvedTheme;
export type ThemePreference = "dark" | "light" | "system";

export const THEME_PREFERENCES = ["dark", "light", "system"] as const;
export const DEFAULT_THEME: ThemePreference = "dark";

export const THEME_LABELS: Record<ThemePreference, string> = {
  dark: "Tối",
  light: "Sáng",
  system: "Hệ thống",
};

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "dark" || value === "light" || value === "system";
}

/**
 * Chuyển lựa chọn của người dùng thành theme thực tế.
 * Không truyền gì → dark (mặc định). `system` + không biết scheme hệ thống → dark.
 */
export function resolveThemeMode(
  preference?: ThemePreference,
  systemScheme?: ResolvedTheme | null,
): ResolvedTheme {
  const pref = preference ?? DEFAULT_THEME;
  if (pref === "system") return systemScheme ?? "dark";
  return pref;
}
