import { breakpoints } from "../../tokens";

export type ResponsiveSheetSize = "sm" | "md" | "lg";

export interface ResponsiveSheetLayout {
  desktop: boolean;
  maxWidth: number | undefined;
  maxHeight: "80%" | "88%";
}

/** Quy tắc khung chung: drawer dưới desktop, popup giữa màn từ desktop. */
export function responsiveSheetLayout(
  width: number,
  size: ResponsiveSheetSize = "md",
): ResponsiveSheetLayout {
  const desktop = width >= breakpoints.desktop;
  const maxWidth = size === "sm" ? 480 : size === "md" ? 520 : 560;
  return {
    desktop,
    maxWidth: desktop ? maxWidth : undefined,
    maxHeight: desktop ? "80%" : "88%",
  };
}
