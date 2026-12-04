import { radius, spacing } from "@jars/ui";
import { SkeletonBox } from "@jars/ui/components";
import { View } from "react-native";

/** Khung xương của thẻ tổng kết mobile. */
export function SkeletonSummary() {
  return (
    <SkeletonBox
      tone="s1"
      bordered
      borderRadius={radius["2xl"]}
      style={{ padding: 15, gap: 11 }}
    >
      <SkeletonBox width={90} height={12} borderRadius={6} tone="s3" />
      <SkeletonBox width={200} height={28} borderRadius={radius.sm} tone="s3" />
      <SkeletonBox width={160} height={12} borderRadius={6} tone="s2" />
      <SkeletonBox height={104} borderRadius={radius.lg} tone="s2" />
    </SkeletonBox>
  );
}

/** Khung xương khối tổng kết desktop. */
export function SkeletonDesktopSummary({
  compact = false,
}: {
  compact?: boolean | undefined;
}) {
  return (
    <SkeletonBox
      tone="s1"
      bordered
      borderRadius={radius["2xl"]}
      style={{
        paddingVertical: compact ? 14 : 18,
        paddingHorizontal: compact ? spacing[4] : spacing[5],
        gap: compact ? spacing[3] : spacing[4],
      }}
    >
      <View
        accessibilityLabel="Đang tải tổng kết tháng"
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[4],
        }}
      >
        <View style={{ gap: spacing[2] }}>
          <SkeletonBox width={120} height={12} borderRadius={6} tone="s3" />
          <SkeletonBox
            width={compact ? 180 : 230}
            height={compact ? 24 : 30}
            borderRadius={radius.sm}
            tone="s3"
          />
        </View>
        <View style={{ flexDirection: "row", gap: spacing[3] }}>
          <SkeletonBox
            width={compact ? 136 : 158}
            height={compact ? 52 : 58}
            borderRadius={radius.button}
            tone="s2"
          />
          <SkeletonBox
            width={compact ? 136 : 158}
            height={compact ? 52 : 58}
            borderRadius={radius.button}
            tone="s2"
          />
        </View>
      </View>
      <SkeletonBox height={36} borderRadius={radius.md} tone="s2" />
    </SkeletonBox>
  );
}
