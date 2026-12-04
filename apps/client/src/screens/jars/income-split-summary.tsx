import { Pressable, UiIcon, UiText } from "@jars/ui/components";
import { View } from "react-native";
import type { InteractiveSplitResult } from "./income-split-logic";
import { vnd } from "./jar-shared";

/** Tổng số đã chia và hướng dẫn chỉnh riêng cho lần nạp hiện tại. */
export function IncomeSplitSummary({
  editingJarId,
  hasEdits,
  incomeAmount,
  split,
  onResetAll,
}: {
  editingJarId: string | null;
  hasEdits: boolean;
  incomeAmount: number;
  split: InteractiveSplitResult;
  onResetAll: () => void;
}) {
  return (
    <>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          paddingHorizontal: 4,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            flexShrink: 1,
          }}
        >
          <UiIcon
            name={split.canApply ? "check" : "info"}
            size={16}
            color={split.canApply ? "ok" : "warn"}
          />
          <UiText size={12} weight={700} color="tx3">
            {split.canApply
              ? `Tổng ${vnd(incomeAmount)} · luôn bằng số tiền về`
              : `Tổng đang chia ${vnd(split.totalAllocated)} / ${vnd(incomeAmount)}`}
          </UiText>
        </View>
        {hasEdits ? (
          <Pressable accessibilityRole="button" onPress={onResetAll}>
            <UiText size={12} weight={700} color="acc">
              Về công thức
            </UiText>
          </Pressable>
        ) : null}
      </View>
      {!editingJarId ? (
        <UiText size={10} color="tx3" style={{ paddingHorizontal: 4 }}>
          Bấm một dòng để sửa số cho riêng lần này. Công thức trong Cài đặt giữ
          nguyên.
        </UiText>
      ) : null}
    </>
  );
}
