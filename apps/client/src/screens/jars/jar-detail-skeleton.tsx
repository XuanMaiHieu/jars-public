import { SkeletonBox } from "@jars/ui/components";
import { View } from "react-native";

/** Skeleton tải chi tiết hũ. */
export function JarDetailSkeleton({
  showChart = false,
}: {
  showChart?: boolean;
}) {
  return (
    <View style={{ gap: 12 }}>
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={22}
        style={{ padding: 16, gap: 10 }}
      >
        <SkeletonBox width={100} height={14} borderRadius={6} tone="s3" />
        <SkeletonBox width={180} height={36} borderRadius={8} tone="s3" />
        <SkeletonBox width="100%" height={8} borderRadius={999} tone="s2" />
      </SkeletonBox>
      {showChart ? (
        <SkeletonBox
          tone="s1"
          bordered
          borderRadius={22}
          style={{ height: 180 }}
        />
      ) : null}
    </View>
  );
}
