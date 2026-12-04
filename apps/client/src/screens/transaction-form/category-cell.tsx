import { radius } from "@jars/ui";
import {
  CategoryIcon,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { mixHex, withAlpha } from "./color-logic";
import type { TxType } from "./form-logic";

export interface CategoryCellProps {
  /** null = chưa chọn danh mục. */
  category: {
    name: string;
    icon: string | null;
    color: string | null;
  } | null;
  type: TxType;
  hasError?: boolean;
  onPress: () => void;
}

/**
 * Ô danh mục duy nhất của form (108×80): icon màu, nhãn Chi/Thu, tên + mũi tên.
 * Nền và viền pha theo màu của danh mục.
 */
export function CategoryCell({
  category,
  type,
  hasError = false,
  onPress,
}: CategoryCellProps) {
  const { palette } = useJarsUi();
  const tone = type === "income" ? palette.inc : palette.exp;
  const typeLabel = type === "income" ? "Thu" : "Chi";
  const color = category?.color ?? null;
  const name = category?.name ?? "Chọn danh mục";
  const bg = color ? mixHex(color, palette.s1, 0.13) : palette.s1;
  const border = hasError
    ? palette.err
    : color
      ? withAlpha(color, 0.45)
      : palette.bd;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        category
          ? `Danh mục: ${name} (${typeLabel}). Bấm để đổi`
          : "Chọn danh mục"
      }
      aria-haspopup="dialog"
      onPress={onPress}
      style={{
        width: 108,
        height: 80,
        borderRadius: 18,
        paddingVertical: 8,
        paddingHorizontal: 10,
        justifyContent: "space-between",
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: border,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
        }}
      >
        <CategoryIcon
          icon={category?.icon}
          color={color}
          size="xs"
          glyphSize={20}
        />
        <View
          style={{
            height: 20,
            paddingHorizontal: 7,
            borderRadius: radius.full,
            justifyContent: "center",
            backgroundColor: withAlpha(tone, 0.16),
          }}
        >
          <UiText
            size={11}
            lineHeight={14}
            weight={700}
            color={type === "income" ? "inc" : "exp"}
          >
            {typeLabel}
          </UiText>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={13} weight={700} numberOfLines={1}>
            {name}
          </UiText>
        </View>
        <UiIcon name="expand_more" size={18} color="tx2" />
      </View>
    </Pressable>
  );
}
