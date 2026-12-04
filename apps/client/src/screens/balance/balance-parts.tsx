import { radius } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import type { DayCheckpoint } from "../month/month-model";
import type { OpeningRow } from "./balance-logic";

/** Dòng "Đầu tháng" + nút "Chốt số dư" (thẻ mobile và ô Số dư của desktop). */
export function OpeningLine({
  row,
  adjustmentText,
  canCheck,
  onCheck,
}: {
  row: OpeningRow;
  /** "Điều chỉnh khi chốt ±X ₫" hoặc null. */
  adjustmentText: string | null;
  canCheck: boolean;
  onCheck: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "stretch", gap: 8 }}>
        <View
          accessible
          accessibilityLabel={`${row.label}${row.value ? `, ${row.value}` : ""}`}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingVertical: 6,
            paddingLeft: 8,
            paddingRight: 10,
            borderRadius: radius.button,
            backgroundColor: palette.s2,
          }}
        >
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 9,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: palette.s3,
            }}
          >
            <UiIcon name={row.icon} size={18} color="tx2" />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <UiText size={12} weight={700} color="tx3" numberOfLines={1}>
              {row.label}
            </UiText>
            {row.value ? (
              <UiText
                size={15}
                weight={700}
                color={row.amount !== null && row.amount < 0 ? "err" : "tx"}
                numberOfLines={1}
              >
                {row.value}
              </UiText>
            ) : null}
          </View>
        </View>
        {canCheck ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chốt số dư"
            aria-haspopup="dialog"
            onPress={onCheck}
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              borderRadius: radius.button,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: pressed ? palette.s2 : "transparent",
            })}
          >
            <UiIcon name="task_alt" size={20} color="acc" />
            <UiText size={14} weight={700} color="acc" numberOfLines={1}>
              Chốt số dư
            </UiText>
          </Pressable>
        ) : null}
      </View>
      {adjustmentText ? (
        <UiText size={12} color="tx3">
          {adjustmentText}
        </UiText>
      ) : null}
    </View>
  );
}

/** Dòng lần chốt trong danh sách (mobile gọn / desktop một dòng). */
export function CheckpointRow({
  item,
  first,
  desktop = false,
  onPress,
}: {
  item: DayCheckpoint;
  first: boolean;
  desktop?: boolean;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Chốt số dư, ${item.sub}, ${item.amountText}`}
      onPress={onPress}
      style={({
        pressed,
        hovered,
      }: {
        pressed: boolean;
        hovered?: boolean;
      }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: desktop ? 14 : 12,
        paddingVertical: 12,
        paddingHorizontal: desktop ? 16 : 12,
        backgroundColor:
          pressed || (desktop && hovered) ? palette.s2 : palette.s1,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.bd,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 13,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: palette.s3,
        }}
      >
        <UiIcon name="task_alt" size={22} color="acc" />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <UiText size={15} weight={700} numberOfLines={1}>
          Chốt số dư
        </UiText>
        <UiText size={13} color="tx3" numberOfLines={1}>
          {item.sub}
        </UiText>
      </View>
      <UiText
        size={15}
        weight={700}
        color="tx2"
        align="right"
        numberOfLines={1}
      >
        {item.amountText}
      </UiText>
    </Pressable>
  );
}
