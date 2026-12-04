import type { ViewStyle } from "react-native";
import {
  type ColorPalette,
  DANGER_SOLID_TEXT,
  getColors,
  type ResolvedTheme,
  radius,
  spacing,
} from "../../tokens";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "danger-solid";

export interface ButtonStyleResult {
  container: ViewStyle;
  /** Màu chữ / icon / spinner. */
  textColor: string;
}

/** Ánh xạ biến thể + trạng thái nút sang style (màu lấy từ palette của context). */
export function getButtonStyles({
  variant,
  disabled,
  palette,
}: {
  variant: ButtonVariant;
  disabled: boolean;
  palette: ColorPalette;
}): ButtonStyleResult {
  const base: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing[2],
    borderRadius: radius.button,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderWidth: 1,
  };

  if (disabled) {
    if (variant === "ghost") {
      return {
        container: {
          ...base,
          backgroundColor: "transparent",
          borderColor: "transparent",
          opacity: 0.5,
        },
        textColor: palette.tx3,
      };
    }
    if (variant === "danger") {
      return {
        container: {
          ...base,
          backgroundColor: "transparent",
          borderColor: palette.err,
          opacity: 0.5,
        },
        textColor: palette.err,
      };
    }
    return {
      container: {
        ...base,
        backgroundColor: palette.s3,
        borderColor: "transparent",
      },
      textColor: palette.tx3,
    };
  }

  switch (variant) {
    case "primary":
      return {
        container: {
          ...base,
          backgroundColor: palette.acc,
          borderColor: "transparent",
        },
        textColor: palette.accTx,
      };
    case "secondary":
      return {
        container: {
          ...base,
          backgroundColor: palette.s2,
          borderColor: palette.bd,
        },
        textColor: palette.tx,
      };
    case "ghost":
      return {
        container: {
          ...base,
          backgroundColor: "transparent",
          borderColor: "transparent",
        },
        textColor: palette.tx2,
      };
    case "danger":
      return {
        container: {
          ...base,
          backgroundColor: "transparent",
          borderColor: palette.err,
        },
        textColor: palette.err,
      };
    case "danger-solid":
      return {
        container: {
          ...base,
          backgroundColor: palette.err,
          borderColor: "transparent",
        },
        // Chữ cố định `#1A0605` (DANGER_SOLID_TEXT) theo `TrangThai.dc.html`.
        textColor: DANGER_SOLID_TEXT,
      };
  }
}

/** Màu icon/ActivityIndicator/chữ bên trong Button theo theme. */
export function getButtonContentColor(
  variant: ButtonVariant,
  disabled: boolean,
  theme: ResolvedTheme,
): string {
  return getButtonStyles({ variant, disabled, palette: getColors(theme) })
    .textColor;
}
