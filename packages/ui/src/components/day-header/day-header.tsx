import { View } from "react-native";
import { fontSize } from "../shared/metrics";
import { UiText } from "../shared/ui-text";

export interface DayHeaderProps {
  /** Nhãn ngày đã định dạng, vd "Thứ Bảy, 14/11" (`formatVnDate(iso, "day-header")`). */
  label: string;
  /** Tổng ngày đã định dạng kèm dấu, vd "−28.000". */
  total: string;
}

/** Tiêu đề nhóm ngày: nhãn bên trái, tổng ngày bên phải (canvas Thang). */
export function DayHeader({ label, total }: DayHeaderProps) {
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${label}, ${total}`}
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: 12,
        paddingHorizontal: 4,
        paddingBottom: 8,
      }}
    >
      <View style={{ flexShrink: 1 }}>
        <UiText
          size={fontSize.small}
          weight={700}
          color="tx2"
          numberOfLines={1}
        >
          {label}
        </UiText>
      </View>
      <UiText size={fontSize.small} weight={700} color="tx2">
        {total}
      </UiText>
    </View>
  );
}
