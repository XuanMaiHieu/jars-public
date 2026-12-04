import { MaterialIcons } from "@expo/vector-icons";
import { toMaterialIconName } from "@jars/ui";
import type { ComponentProps } from "react";

type MaterialIconName = ComponentProps<typeof MaterialIcons>["name"];

export interface IconProps {
  /** Tên Material Symbols snake_case, vd `local_gas_station`. */
  name: string;
  size?: number;
  color: string;
}

/** Icon Material trên cả web và native (cùng bộ glyph MaterialIcons của @expo/vector-icons). */
export function Icon({ name, size = 22, color }: IconProps) {
  return (
    <MaterialIcons
      name={toMaterialIconName(name) as MaterialIconName}
      size={size}
      color={color}
    />
  );
}
