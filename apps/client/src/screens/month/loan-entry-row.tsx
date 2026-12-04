import {
  fontSize,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { tint } from "../jars/jar-shared";
import type { DayLoan } from "./month-model";

/**
 * Dòng lần ghi mượn/nợ xen trong danh sách ngày:
 * - Giữ nguyên kích thước & khung cột thẳng hàng với `TransactionRow` (mobile) và `DesktopRow` (desktop).
 * - Có vạch nhấn dọc bên trái, nền pha sắc ấm nhẹ, ô icon viền và pill phân loại
 *   để phân biệt rõ với các giao dịch Chi/Thu thông thường.
 */
export function LoanEntryRow({
  item,
  first,
  desktop = false,
  compact = false,
  onPress,
}: {
  item: DayLoan;
  first: boolean;
  desktop?: boolean;
  compact?: boolean;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  const { row } = item;
  const isIncoming = row.tone === "inc";
  const isForgive = item.entry.kind === "forgive";
  const accentColor = isIncoming ? palette.inc : palette.acc;
  const iconColor = isIncoming ? "inc" : isForgive ? "tx3" : "acc";
  const pillColor = isIncoming ? "inc" : "acc";

  const iconBox = (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        backgroundColor: tint(accentColor, 0.14),
        borderWidth: 1,
        borderColor: tint(accentColor, 0.42),
      }}
    >
      <UiIcon name={row.icon} size={22} color={iconColor} />
    </View>
  );

  const badgePill = (
    <View
      style={{
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
        flexShrink: 0,
        backgroundColor: tint(accentColor, 0.16),
      }}
    >
      <UiText size={11} weight={700} color={pillColor} numberOfLines={1}>
        {row.badge}
      </UiText>
    </View>
  );

  const baseStyle = (pressed: boolean, hovered?: boolean) => ({
    minHeight: 44,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: desktop ? 14 : 12,
    paddingVertical: 12,
    paddingRight: desktop ? 16 : 12,
    paddingLeft: desktop ? 13 : 9,
    borderLeftWidth: 3,
    borderLeftColor: tint(palette.acc, 0.8),
    backgroundColor:
      pressed || (desktop && hovered) ? palette.s2 : tint(palette.acc, 0.05),
    borderTopWidth: first ? 0 : 1,
    borderTopColor: palette.bd,
  });

  if (desktop) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.title}, ${row.badge}, ${row.desktopNote}, ${row.amountText}`}
        onPress={onPress}
        style={({
          pressed,
          hovered,
        }: {
          pressed: boolean;
          hovered?: boolean;
        }) => baseStyle(pressed, hovered)}
      >
        {iconBox}
        <View
          style={{
            flex: 1,
            minWidth: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          <UiText
            size={fontSize.row}
            weight={700}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {row.title}
          </UiText>
          {badgePill}
        </View>
        {compact ? null : (
          <View style={{ flex: 2, minWidth: 0 }}>
            <UiText size={14} color="tx3" numberOfLines={1}>
              {row.desktopNote}
            </UiText>
          </View>
        )}
        <View style={{ width: 48 }}>
          <UiText size={fontSize.small} color="tx3">
            {item.time}
          </UiText>
        </View>
        <View
          style={{
            minWidth: compact ? 96 : 120,
            alignItems: "flex-end",
          }}
        >
          <UiText
            size={fontSize.row}
            weight={700}
            color={row.tone}
            align="right"
          >
            {row.amountText}
          </UiText>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.title}, ${row.badge}, ${row.mobileSub}, ${row.amountText}`}
      onPress={onPress}
      style={({ pressed }: { pressed: boolean }) => baseStyle(pressed)}
    >
      {iconBox}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            minWidth: 0,
          }}
        >
          <UiText
            size={fontSize.row}
            weight={700}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {row.title}
          </UiText>
          {badgePill}
        </View>
        <UiText
          size={fontSize.rowSub}
          color="tx3"
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {`${row.mobileSub} · ${item.time}`}
        </UiText>
      </View>
      <View style={{ alignItems: "flex-end", gap: 2, flexShrink: 0 }}>
        <UiText size={fontSize.row} weight={700} color={row.tone} align="right">
          {row.amountText}
        </UiText>
        <UiText size={11} weight={600} color="tx3" numberOfLines={1}>
          {row.balanceCaption}
        </UiText>
      </View>
    </Pressable>
  );
}
