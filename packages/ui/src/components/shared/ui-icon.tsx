import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { toMaterialIconName } from "../../icons";
import { resolveUiColor, type UiColor } from "./ui-color";
import { type JarsUiOverrides, useJarsUi } from "./ui-context";

type MaterialIconName = ComponentProps<typeof MaterialIcons>["name"];

export interface UiIconProps extends Pick<JarsUiOverrides, "theme"> {
  /** Tên Material Symbols snake_case, vd `calendar_month`. */
  name: string;
  size?: number | undefined;
  /** Token màu, hoặc mã màu cụ thể (vd glyph trên bubble danh mục). */
  color: UiColor;
}

/** Icon Material duy nhất của `@jars/ui` (map snake_case → tên MaterialIcons). */
export function UiIcon({ name, size = 22, color, theme }: UiIconProps) {
  const { palette } = useJarsUi({ theme });
  return (
    <MaterialIcons
      name={toMaterialIconName(name) as MaterialIconName}
      size={size}
      color={resolveUiColor(palette, color)}
    />
  );
}
