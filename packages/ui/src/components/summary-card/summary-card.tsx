import type { ReactNode } from "react";
import { View } from "react-native";
import { fontSize, shape } from "../shared/metrics";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import { balanceFontSize, statFontSize } from "./summary-fit";
import { clampPercent, spentCaption } from "./summary-logic";

export interface SummaryCardProps {
  /** Số dư đã định dạng kèm dấu và ₫, vd "+112.500.000 ₫" (người gọi dùng `formatVnd`). */
  balanceText: string;
  /** Thu nhập / chi tiêu đã định dạng, vd "+120.000.000" / "−8.500.000". */
  incomeText: string;
  expenseText: string;
  /** % thu nhập đã chi (0–100; tự kẹp). Tính bằng `spentPercent(income, expense)`. */
  spentPercent: number;
  /** Chỗ cho huy hiệu đồng bộ (vd `<SyncStatusBadge status="synced" />`). */
  syncBadge?: ReactNode;
  balanceLabel?: string;
  incomeLabel?: string;
  expenseLabel?: string;
  /** Ghi đè dòng chú thích dưới thanh (mặc định "Đã chi N% thu nhập của tháng"). */
  spentCaptionText?: string;
  /** Màu số lớn: "err" cho số dư âm. Mặc định "tx". */
  balanceTone?: "tx" | "err";
  /** Nhãn nhỏ cạnh tiêu đề số lớn, vd "DỰ KIẾN". */
  badgeText?: string;
  /** Chỗ chèn dưới số lớn (dòng "Đầu tháng" + nút "Chốt số dư"). */
  balanceExtra?: ReactNode;
}

function MiniCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: string;
  tone: "inc" | "exp";
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        padding: 12,
        borderRadius: shape.miniCard,
        backgroundColor: palette.s2,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <UiIcon name={icon} size={18} color={tone} />
        <UiText
          size={fontSize.overline}
          weight={700}
          color="tx3"
          letterSpacing={0.72}
          uppercase
          numberOfLines={1}
        >
          {label}
        </UiText>
      </View>
      <View style={{ marginTop: 4 }}>
        <UiText
          size={statFontSize(value.length)}
          lineHeight={fontSize.stat + 5}
          weight={700}
          color={tone}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {value}
        </UiText>
      </View>
    </View>
  );
}

/** Thẻ tổng kết tháng: số dư, thanh % đã chi, thẻ thu/chi (canvas Thang). */
export function SummaryCard({
  balanceText,
  incomeText,
  expenseText,
  spentPercent,
  syncBadge,
  balanceLabel = "Số dư",
  incomeLabel = "Thu nhập",
  expenseLabel = "Chi tiêu",
  spentCaptionText,
  balanceTone = "tx",
  badgeText,
  balanceExtra,
}: SummaryCardProps) {
  const { palette } = useJarsUi();
  const percent = clampPercent(spentPercent);
  return (
    <View
      accessibilityLabel="Tổng kết tháng"
      style={{
        padding: 20,
        borderRadius: shape.summaryCard,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View
          style={{
            flex: 1,
            minWidth: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          <UiText size={fontSize.small} weight={600} color="tx2">
            {balanceLabel}
          </UiText>
          {badgeText ? (
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 999,
                backgroundColor: palette.s3,
              }}
            >
              <UiText
                size={11}
                weight={700}
                color="tx2"
                letterSpacing={0.44}
                uppercase
              >
                {badgeText}
              </UiText>
            </View>
          ) : null}
        </View>
        {syncBadge ?? null}
      </View>
      <View style={{ marginTop: 6 }}>
        <UiText
          size={balanceFontSize(balanceText.length)}
          lineHeight={Math.round(fontSize.balance * 1.3)}
          weight={700}
          color={balanceTone}
          letterSpacing={-0.34}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {balanceText}
        </UiText>
      </View>
      {balanceExtra ? (
        <View style={{ marginTop: 8 }}>{balanceExtra}</View>
      ) : null}
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={{
          marginTop: 14,
          height: 8,
          borderRadius: 999,
          backgroundColor: palette.s3,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            width: `${percent}%`,
            height: 8,
            borderRadius: 999,
            backgroundColor: palette.exp,
          }}
        />
      </View>
      <View style={{ marginTop: 6 }}>
        <UiText size={fontSize.caption} color="tx3">
          {spentCaptionText ?? spentCaption(percent)}
        </UiText>
      </View>
      <View style={{ marginTop: 16, flexDirection: "row", gap: 12 }}>
        <MiniCard
          label={incomeLabel}
          value={incomeText}
          icon="south_west"
          tone="inc"
        />
        <MiniCard
          label={expenseLabel}
          value={expenseText}
          icon="north_east"
          tone="exp"
        />
      </View>
    </View>
  );
}
