import { View } from "react-native";
import { fontSize, shape } from "../shared/metrics";
import { useJarsUi } from "../shared/ui-context";
import { UiText } from "../shared/ui-text";
import { type SyncStatus, syncStatusMeta } from "../summary-card/summary-logic";

export interface SyncStatusBadgeProps {
  status: SyncStatus;
  /** Ghi đè nhãn mặc định ("Đã đồng bộ", "Đang đồng bộ…", "Lỗi đồng bộ", "Offline"). */
  label?: string | undefined;
  /**
   * `pill` (mặc định): viên thuốc chấm màu + nhãn (Main.dc.html, huy hiệu của SummaryCard / Cài đặt).
   * `card`: thẻ có thêm dòng phụ `detail` (thẻ đồng bộ ở đáy Sidebar desktop).
   */
  variant?: "pill" | "card" | undefined;
  /** Dòng phụ (chỉ hiện ở `card`), vd "08:57 · Google Sheet". */
  detail?: string | undefined;
}

function StatusDot({ status }: { status: SyncStatus }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: palette[syncStatusMeta(status).dot],
      }}
    />
  );
}

/**
 * Trạng thái đồng bộ: chấm màu (ok / acc / err / tx3) + nhãn tiếng Việt.
 * Dùng cho SummaryCard (`syncBadge`), Sidebar và màn Đồng bộ & Cài đặt (A-06).
 */
export function SyncStatusBadge({
  status,
  label,
  variant = "pill",
  detail,
}: SyncStatusBadgeProps) {
  const { palette } = useJarsUi();
  const text = label ?? syncStatusMeta(status).label;

  if (variant === "card") {
    return (
      <View
        accessible
        accessibilityLabel={`${text}${detail ? `, ${detail}` : ""}`}
        style={{
          padding: 12,
          borderRadius: shape.syncCard,
          backgroundColor: palette.s2,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <StatusDot status={status} />
          <UiText size={fontSize.small} weight={700} numberOfLines={1}>
            {text}
          </UiText>
        </View>
        {detail ? (
          <View style={{ marginTop: 2 }}>
            <UiText size={fontSize.small} color="tx3" numberOfLines={1}>
              {detail}
            </UiText>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View
      accessible
      accessibilityLabel={text}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: palette.s2,
      }}
    >
      <StatusDot status={status} />
      <UiText size={fontSize.caption} weight={600} color="tx2">
        {text}
      </UiText>
    </View>
  );
}
