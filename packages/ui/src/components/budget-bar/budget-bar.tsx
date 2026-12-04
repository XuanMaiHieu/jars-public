import { View } from "react-native";
import { resolveUiColor, type UiColor } from "../shared/ui-color";
import { useJarsUi } from "../shared/ui-context";
import { budgetBarGeometry } from "./budget-bar-logic";

export interface BudgetBarProps {
  /** Đã chi / hạn mức × 100 (null = chưa có hạn mức). */
  pct: number | null;
  /** Vị trí "đáng lẽ đến hôm nay" (%), null = không vẽ vạch. */
  markPct?: number | null | undefined;
  /** Màu phần đã chi (token hoặc mã cố định). */
  color: UiColor;
  /** Chiều cao thanh (card 10, chi tiết 12). */
  height?: number | undefined;
}

/** Thanh tiến độ ngân sách có vạch dọc tại mức đáng lẽ đã chi đến hôm nay. */
export function BudgetBar({
  pct,
  markPct = null,
  color,
  height = 10,
}: BudgetBarProps) {
  const { palette } = useJarsUi();
  const g = budgetBarGeometry(pct, markPct);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        height,
        borderRadius: 999,
        backgroundColor: palette.s3,
        width: "100%",
      }}
    >
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: `${g.fillPct}%`,
          borderRadius: 999,
          backgroundColor: resolveUiColor(palette, color),
        }}
      />
      {g.markPct !== null ? (
        <View
          style={{
            position: "absolute",
            top: -4,
            bottom: -4,
            left: `${g.markPct}%`,
            width: 2,
            marginLeft: -1,
            borderRadius: 1,
            backgroundColor: palette.tx,
          }}
        />
      ) : null}
    </View>
  );
}
