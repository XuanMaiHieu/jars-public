import { View } from "react-native";
import { CategoryIcon } from "../category-icon/category-icon";
import { dim, fontSize, shape } from "../shared/metrics";
import { Pressable } from "../shared/pressable";
import { useJarsUi } from "../shared/ui-context";
import { UiText } from "../shared/ui-text";
import { toGridRows } from "./grid-rows";

export interface CategoryGridItem {
  id: string;
  name: string;
  /** Material Symbols snake_case. */
  icon: string;
  /** Hex nền bubble. */
  color: string;
}

export interface CategoryGridProps {
  items: readonly CategoryGridItem[];
  selectedId?: string | null | undefined;
  onSelect: (id: string) => void;
  columns?: number;
}

/** Lưới danh mục 4 cột: bubble + tên, ô đang chọn viền accent (canvas ThemGiaoDich). */
export function CategoryGrid({
  items,
  selectedId,
  onSelect,
  columns = 4,
}: CategoryGridProps) {
  const { palette } = useJarsUi();
  const rows = toGridRows(items, columns);
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {rows.map((row, rowIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: hàng chỉ phụ thuộc vị trí
        <View key={rowIndex} style={{ flexDirection: "row", gap: 8 }}>
          {row.map((item, colIndex) => {
            if (!item) {
              // biome-ignore lint/suspicious/noArrayIndexKey: ô đệm không có id
              return <View key={`pad-${colIndex}`} style={{ flex: 1 }} />;
            }
            const selected = item.id === selectedId;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="radio"
                accessibilityLabel={item.name}
                accessibilityState={{ selected, checked: selected }}
                onPress={() => onSelect(item.id)}
                style={({ pressed }) => ({
                  flex: 1,
                  minWidth: 0,
                  height: dim.tileHeight,
                  borderRadius: shape.tile,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  backgroundColor: pressed ? palette.s2 : palette.s1,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? palette.acc : palette.bd,
                })}
              >
                <CategoryIcon icon={item.icon} color={item.color} size="xs" />
                <View style={{ alignSelf: "stretch", paddingHorizontal: 4 }}>
                  <UiText
                    size={fontSize.tile}
                    weight={700}
                    color="tx2"
                    align="center"
                    numberOfLines={1}
                  >
                    {item.name}
                  </UiText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
