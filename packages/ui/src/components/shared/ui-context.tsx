import { createContext, type ReactNode, useContext, useMemo } from "react";
import {
  type ColorPalette,
  colors,
  type FontWeight,
  type ResolvedTheme,
} from "../../tokens";
import { type FontFamilyProp, resolveFontFamily } from "./font-family";

/**
 * Ngữ cảnh UI duy nhất của `@jars/ui` (ADR 16): theme + bảng màu + font.
 *
 * Cố ý KHÔNG dùng className/CSS variables của NativeWind: màu lấy thẳng từ token
 * `colors[mode]` và gắn bằng `style`, nên chạy giống hệt trên web và native
 * (kể cả bên trong `Modal`: React context đi xuyên qua Modal/portal).
 * App bọc cây bằng <JarsUiProvider> (xem apps/client/src/ui/ui-bridge.tsx).
 */
export interface JarsUiContextValue {
  mode: ResolvedTheme;
  palette: ColorPalette;
  /** Tên font-family cho một độ đậm; `undefined` = font hệ thống. */
  familyFor: (weight: FontWeight) => string | undefined;
}

const DEFAULT_VALUE: JarsUiContextValue = {
  mode: "dark",
  palette: colors.dark,
  familyFor: () => undefined,
};

const JarsUiContext = createContext<JarsUiContextValue>(DEFAULT_VALUE);

export interface JarsUiProviderProps {
  mode: ResolvedTheme;
  familyFor?: ((weight: FontWeight) => string | undefined) | undefined;
  children: ReactNode;
}

export function JarsUiProvider({
  mode,
  familyFor,
  children,
}: JarsUiProviderProps) {
  const value = useMemo<JarsUiContextValue>(
    () => ({
      mode,
      palette: colors[mode],
      familyFor: familyFor ?? DEFAULT_VALUE.familyFor,
    }),
    [mode, familyFor],
  );
  return (
    <JarsUiContext.Provider value={value}>{children}</JarsUiContext.Provider>
  );
}

/** Ghi đè theo từng component (props `theme` / `fontFamily` của các component cơ bản). */
export interface JarsUiOverrides {
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
}

export function useJarsUi(overrides?: JarsUiOverrides): JarsUiContextValue {
  const ctx = useContext(JarsUiContext);
  const theme = overrides?.theme;
  const fontFamily = overrides?.fontFamily;
  return useMemo<JarsUiContextValue>(() => {
    if (theme === undefined && fontFamily === undefined) return ctx;
    return {
      mode: theme ?? ctx.mode,
      palette: theme ? colors[theme] : ctx.palette,
      familyFor: (weight) =>
        resolveFontFamily(fontFamily, ctx.familyFor, weight),
    };
  }, [ctx, theme, fontFamily]);
}
