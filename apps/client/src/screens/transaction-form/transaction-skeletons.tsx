import { radius, spacing } from "@jars/ui";
import { SkeletonBox, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";

/** Khung xương lưới 8 danh mục trong form mobile (`ThemGiaoDich.dc.html`). */
export function CategoryTilesSkeleton() {
  return (
    <View
      accessibilityLabel="Đang tải danh mục"
      accessibilityRole="progressbar"
      style={{ gap: 8 }}
    >
      {[0, 1].map((row) => (
        <View key={row} style={{ flexDirection: "row", gap: 8 }}>
          {[0, 1, 2, 3].map((col) => (
            <SkeletonBox
              key={col}
              tone="s1"
              bordered
              borderRadius={16}
              height={72}
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <SkeletonBox width={34} height={34} borderRadius={11} tone="s3" />
              <SkeletonBox width={44} height={10} borderRadius={5} tone="s2" />
            </SkeletonBox>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Khung xương chip danh mục trong panel desktop. */
export function CategoryChipsSkeleton() {
  return (
    <View
      accessibilityLabel="Đang tải danh mục"
      accessibilityRole="progressbar"
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
    >
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <SkeletonBox
          key={i}
          height={40}
          borderRadius={12}
          tone="s2"
          bordered
          style={{ flexBasis: "47%", flexGrow: 1, maxWidth: "48.8%" }}
        />
      ))}
    </View>
  );
}

/** Khung xương khi đang tải giao dịch để sửa (`screen` hoặc `panel`). */
export function TransactionFormSkeleton({
  variant = "screen",
  topInset = 12,
}: {
  variant?: "screen" | "panel" | undefined;
  topInset?: number | undefined;
}) {
  const { palette } = useJarsUi();

  if (variant === "panel") {
    return (
      <View
        accessibilityLabel="Đang tải giao dịch"
        accessibilityRole="progressbar"
        style={{
          flex: 1,
          backgroundColor: palette.s1,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: palette.bd,
          padding: 20,
          gap: 14,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <SkeletonBox width={130} height={20} borderRadius={8} tone="s3" />
          <SkeletonBox width={40} height={40} borderRadius={12} tone="s2" />
        </View>
        <SkeletonBox
          width="100%"
          height={44}
          borderRadius={radius.segment}
          tone="s2"
        />
        <SkeletonBox
          width="100%"
          height={52}
          borderRadius={radius.input}
          tone="s2"
        />
        <CategoryChipsSkeleton />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <SkeletonBox
            height={44}
            borderRadius={radius.input}
            tone="s2"
            style={{ flex: 1 }}
          />
          <SkeletonBox
            height={44}
            borderRadius={radius.input}
            tone="s2"
            style={{ flex: 1 }}
          />
        </View>
        <SkeletonBox
          width="100%"
          height={68}
          borderRadius={radius.input}
          tone="s2"
        />
        <View style={{ flex: 1 }} />
        <SkeletonBox
          width="100%"
          height={48}
          borderRadius={radius.lg}
          tone="s3"
        />
      </View>
    );
  }

  return (
    <View
      accessibilityLabel="Đang tải giao dịch"
      accessibilityRole="progressbar"
      style={{
        flex: 1,
        backgroundColor: palette.bg,
        paddingTop: topInset,
        paddingHorizontal: spacing[4],
        paddingBottom: spacing[5],
        gap: 12,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          height: 52,
        }}
      >
        <SkeletonBox
          width={44}
          height={44}
          borderRadius={radius.button}
          tone="s1"
        />
        <SkeletonBox width={120} height={20} borderRadius={8} tone="s3" />
        <SkeletonBox
          width={44}
          height={44}
          borderRadius={radius.button}
          tone="s1"
        />
      </View>
      <SkeletonBox
        width="100%"
        height={48}
        borderRadius={radius.segment}
        tone="s2"
      />
      <SkeletonBox
        width={180}
        height={44}
        borderRadius={12}
        tone="s2"
        style={{ alignSelf: "center", marginVertical: 6 }}
      />
      <CategoryTilesSkeleton />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <SkeletonBox
          height={48}
          borderRadius={radius.button}
          tone="s1"
          style={{ flex: 1 }}
        />
        <SkeletonBox
          height={48}
          borderRadius={radius.button}
          tone="s1"
          style={{ flex: 1.3 }}
        />
      </View>
      <View style={{ flex: 1 }} />
      <SkeletonBox
        width="100%"
        height={218}
        borderRadius={radius.lg}
        tone="s1"
      />
      <SkeletonBox
        width="100%"
        height={54}
        borderRadius={radius.lg}
        tone="s3"
      />
    </View>
  );
}
