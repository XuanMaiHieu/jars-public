import {
  CategoryIcon,
  dim,
  Pressable,
  type UiColor,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { tint } from "./jar-shared";
import type { JarLedgerRow } from "./jars-logic";

/** Một dòng trong thẻ Biến động tháng này (hỗ trợ cả dòng Đổi tài sản Đầu tư). */
export function JarLedgerRowItem({
  row,
  onPress,
}: {
  row: JarLedgerRow;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  const isBuyInvest = row.kind === "invest-buy";
  const isSellInvest = row.kind === "invest-sell";
  const iconBg = isBuyInvest
    ? tint(palette.acc, 0.14)
    : isSellInvest
      ? tint(palette.inc, 0.12)
      : palette.s2;
  const iconColor: UiColor = isBuyInvest
    ? "acc"
    : isSellInvest || row.kind === "in"
      ? "inc"
      : "tx2";
  const amountColor: UiColor =
    row.kind === "expense"
      ? "exp"
      : isSellInvest || row.kind === "in"
        ? "inc"
        : "tx2";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.title}, ${row.amountText} đồng`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: dim.touch,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 8,
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        backgroundColor: pressed ? palette.s2 : "transparent",
      })}
    >
      {row.kind === "expense" ? (
        <CategoryIcon icon={row.icon} color={row.color} size="xs" />
      ) : (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            backgroundColor: iconBg,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name={row.icon} size={20} color={iconColor} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <UiText size={14} weight={700} numberOfLines={1}>
          {row.title}
        </UiText>
        {row.badge ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: 999,
                backgroundColor: isBuyInvest
                  ? tint(palette.acc, 0.14)
                  : tint(palette.inc, 0.12),
              }}
            >
              <UiText
                size={10}
                weight={700}
                color={isBuyInvest ? "acc" : "inc"}
              >
                {row.badge}
              </UiText>
            </View>
            <UiText size={12} color="tx3" numberOfLines={1} style={{ flex: 1 }}>
              {row.subtitle}
            </UiText>
          </View>
        ) : (
          <UiText size={12} color="tx3" numberOfLines={1}>
            {row.subtitle}
          </UiText>
        )}
      </View>
      <UiText size={15} weight={700} color={amountColor}>
        {row.amountText}
      </UiText>
    </Pressable>
  );
}
