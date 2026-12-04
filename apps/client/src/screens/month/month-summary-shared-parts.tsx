import { radius, spacing } from "@jars/ui";
import { UiText, useJarsUi } from "@jars/ui/components";
import { useMemo } from "react";
import { View } from "react-native";
import type { MonthData } from "../../data/queries";
import { countByType } from "./month-model";
import {
  buildMonthSummaryModel,
  type MonthSummaryViewModel,
} from "./month-summary-logic";

export interface SummaryDataProps {
  data: MonthData;
  month: string;
  nowMonth: string;
  /** `at` của lần chốt đầu tiên trong toàn bộ dữ liệu (null = chưa từng chốt). */
  firstCheckpointAt: string | null;
}

export function useSummaryModel({
  data,
  month,
  nowMonth,
  firstCheckpointAt,
}: SummaryDataProps): MonthSummaryViewModel {
  return useMemo(
    () =>
      buildMonthSummaryModel({
        month,
        nowMonth,
        firstCheckpointAt,
        counts: countByType(data.transactions),
        summary: data.summary,
      }),
    [data, month, nowMonth, firstCheckpointAt],
  );
}

/** Thanh tỷ lệ kép: nền = thu (xanh), phần phủ từ phải = chi (đỏ). */
export function DualToneBar({
  trackTone,
  fillPct,
  height,
  width,
}: {
  trackTone: "inc" | "s3";
  fillPct: number;
  height: number;
  width?: number | undefined;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: fillPct }}
      style={{
        height,
        ...(width !== undefined ? { width } : null),
        borderRadius: radius.full,
        backgroundColor: trackTone === "inc" ? palette.inc : palette.s3,
        overflow: "hidden",
        flexDirection: "row",
        justifyContent: "flex-end",
      }}
    >
      <View
        style={{
          width: `${fillPct}%`,
          height,
          backgroundColor: palette.exp,
        }}
      />
    </View>
  );
}

export function ProjectedPill({ text, size }: { text: string; size: number }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        paddingHorizontal: spacing[2],
        paddingVertical: 2,
        borderRadius: radius.full,
        backgroundColor: palette.s3,
      }}
    >
      <UiText size={size} weight={700} color="tx2" uppercase>
        {text}
      </UiText>
    </View>
  );
}
