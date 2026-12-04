import {
  DEFAULT_THEME,
  isThemePreference,
  type ResolvedTheme,
  resolveThemeMode,
  type ThemePreference,
} from "@jars/ui";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Appearance, Platform, useColorScheme } from "react-native";
import { STORAGE_KEYS, storage } from "../lib/storage";

interface ThemeContextValue {
  /** Lựa chọn của người dùng: dark | light | system. */
  preference: ThemePreference;
  /** Theme đang áp dụng (system đã được giải thành dark/light). */
  resolved: ResolvedTheme;
  setPreference: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] =
    useState<ThemePreference>(DEFAULT_THEME);
  const systemScheme = useColorScheme();

  useEffect(() => {
    let cancelled = false;
    storage.getItem(STORAGE_KEYS.theme).then((saved) => {
      if (!cancelled && isThemePreference(saved)) setPreferenceState(saved);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void storage.setItem(STORAGE_KEYS.theme, next);
  }, []);

  const resolved = resolveThemeMode(
    preference,
    systemScheme === "light" || systemScheme === "dark" ? systemScheme : null,
  );

  // Native: ép giao diện hệ thống (AppCompat night mode) theo theme của app, để nút/biểu tượng
  // của thanh trạng thái + thanh điều hướng Android đúng tương phản kể cả khi lựa chọn của
  // người dùng khác chế độ hệ thống. `system` → trả quyền cho hệ điều hành.
  useEffect(() => {
    if (Platform.OS === "web") return;
    Appearance.setColorScheme(
      preference === "system" ? "unspecified" : resolved,
    );
  }, [preference, resolved]);

  const value = useMemo(
    () => ({ preference, resolved, setPreference }),
    [preference, resolved, setPreference],
  );
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme phải nằm trong <ThemeProvider>");
  return ctx;
}
