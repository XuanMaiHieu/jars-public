import type { UiColor } from "../shared/ui-color";

export type EmptyStateTone = "default" | "error";

export interface EmptyStateToneConfig {
  iconColor: UiColor;
  accessibilityRole: "alert" | undefined;
}

/** Màu icon và vai trò truy cập theo sắc thái của EmptyState. */
export function resolveEmptyStateTone(
  tone: EmptyStateTone = "default",
): EmptyStateToneConfig {
  if (tone === "error") {
    return { iconColor: "err", accessibilityRole: "alert" };
  }
  return { iconColor: "acc", accessibilityRole: undefined };
}
