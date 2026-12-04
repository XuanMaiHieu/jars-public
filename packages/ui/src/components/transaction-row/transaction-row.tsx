import type { ReactNode } from "react";
import { View } from "react-native";
import { CategoryIcon } from "../category-icon/category-icon";
import { fontSize, shape } from "../shared/metrics";
import { Pressable } from "../shared/pressable";
import { useJarsUi } from "../shared/ui-context";
import { UiText } from "../shared/ui-text";
import { buildSubline } from "./subline";

export interface TransactionRowProps {
  categoryName: string;
  /** Material Symbols snake_case. */
  icon: string;
  /** Hex nền bubble. */
  color: string;
  note?: string | null | undefined;
  /** Giờ đã định dạng (giờ VN), vd "08:56". */
  time: string;
  /** Số tiền đã định dạng kèm dấu, vd "−28.000" (người gọi dùng `formatVnd`). */
  amountText: string;
  type: "income" | "expense";
  /** Hàng đầu của nhóm không có đường kẻ trên. */
  first?: boolean;
  onPress?: (() => void) | undefined;
}

/** Một giao dịch: bubble · tên + (ghi chú · giờ) · số tiền căn phải (canvas Thang). */
export function TransactionRow({
  categoryName,
  icon,
  color,
  note,
  time,
  amountText,
  type,
  first = false,
  onPress,
}: TransactionRowProps) {
  const { palette } = useJarsUi();
  const sub = buildSubline(note, time);
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={`${categoryName}, ${sub}, ${amountText}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 12,
        backgroundColor: pressed ? palette.s2 : "transparent",
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.bd,
      })}
    >
      <CategoryIcon icon={icon} color={color} size="sm" glyphSize={22} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <UiText size={fontSize.row} weight={700} numberOfLines={1}>
          {categoryName}
        </UiText>
        <UiText
          size={fontSize.rowSub}
          color="tx3"
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {sub}
        </UiText>
      </View>
      <UiText
        size={fontSize.row}
        weight={700}
        color={type === "income" ? "inc" : "exp"}
        align="right"
      >
        {amountText}
      </UiText>
    </Pressable>
  );
}

export interface TransactionCardProps {
  children: ReactNode;
}

/** Thẻ gom các hàng giao dịch của một ngày (nền s1, bo 18, viền). */
export function TransactionCard({ children }: TransactionCardProps) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        backgroundColor: palette.s1,
        borderRadius: shape.dayCard,
        borderWidth: 1,
        borderColor: palette.bd,
        overflow: "hidden",
      }}
    >
      {children}
    </View>
  );
}
