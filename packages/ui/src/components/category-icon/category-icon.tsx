import { type StyleProp, View, type ViewStyle } from "react-native";
import type { ResolvedTheme } from "../../tokens";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import {
  CATEGORY_ICON_DIMENSIONS,
  type CategoryIconSize,
  resolveCategoryGlyphColor,
  resolveCategoryIconName,
} from "./category-icon-sizes";

export interface CategoryIconProps {
  /** Tên Material Symbols snake_case (vd `local_gas_station`). */
  icon?: string | null | undefined;
  /** Màu nền bubble (hex từ `category-style.json` / DB). */
  color?: string | null | undefined;
  size?: CategoryIconSize | undefined;
  /** Ghi đè cỡ glyph (px) khi design lệch khỏi cỡ chuẩn, vd hàng giao dịch dùng 22. */
  glyphSize?: number | undefined;
  /** Nhãn hỗ trợ đọc màn hình (vd tên danh mục). */
  accessibilityLabel?: string | undefined;
  theme?: ResolvedTheme | undefined;
  /** Style bổ sung cho bubble (thay cho `className` cũ). */
  style?: StyleProp<ViewStyle> | undefined;
}

/** Bubble vuông bo góc hiển thị icon danh mục với glyph màu `#14171D`. */
export function CategoryIcon({
  icon,
  color,
  size = "md",
  glyphSize,
  accessibilityLabel,
  theme,
  style,
}: CategoryIconProps) {
  const { mode, palette } = useJarsUi({ theme });
  const dims = CATEGORY_ICON_DIMENSIONS[size];
  const hasCustomColor = typeof color === "string" && color.trim().length > 0;
  const glyphColor = resolveCategoryGlyphColor(hasCustomColor, mode);
  const iconName = resolveCategoryIconName(icon);

  return (
    <View
      accessibilityRole={accessibilityLabel ? "image" : undefined}
      accessibilityLabel={accessibilityLabel}
      accessible={Boolean(accessibilityLabel)}
      style={[
        {
          width: dims.box,
          height: dims.box,
          borderRadius: dims.radius,
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          backgroundColor: hasCustomColor ? color.trim() : palette.s3,
        },
        style,
      ]}
    >
      <UiIcon
        name={iconName}
        size={glyphSize ?? dims.glyph}
        color={glyphColor}
        theme={theme}
      />
    </View>
  );
}
