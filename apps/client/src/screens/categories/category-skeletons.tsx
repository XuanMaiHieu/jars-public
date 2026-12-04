import { radius, spacing } from "@jars/ui";
import { SkeletonBox, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";

/** Khung xương danh sách danh mục (`DanhMuc.dc.html` / `DesktopDanhMuc.dc.html`). */
export function SkeletonCategoryList({
  wide,
  count = 6,
}: {
  wide: boolean;
  count?: number;
}) {
  const { palette } = useJarsUi();
  const widths = ["44%", "32%", "52%", "38%", "48%", "36%"] as const;

  return (
    <View
      accessibilityLabel="Đang tải danh mục"
      accessibilityRole="progressbar"
      style={{
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        borderRadius: radius["2xl"] - 6,
        overflow: "hidden",
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: danh sách khung xương tĩnh
          key={i}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: wide ? 14 : spacing[3],
            paddingVertical: wide ? 10 : 11,
            paddingHorizontal: wide ? spacing[4] : spacing[3],
            borderTopWidth: i === 0 ? 0 : 1,
            borderTopColor: palette.bd,
          }}
        >
          <SkeletonBox width={36} height={36} borderRadius={12} tone="s3" />
          <View style={{ flex: 1, gap: 6 }}>
            <SkeletonBox
              width={widths[i % widths.length] ?? "40%"}
              height={14}
              borderRadius={6}
              tone="s3"
            />
            {wide ? null : (
              <SkeletonBox width={76} height={10} borderRadius={5} tone="s2" />
            )}
          </View>
          {wide ? (
            <>
              <SkeletonBox width={44} height={12} borderRadius={6} tone="s2" />
              <SkeletonBox width={78} height={12} borderRadius={6} tone="s3" />
            </>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Khung xương màn sửa danh mục trên mobile (`SuaDanhMuc.dc.html`). */
export function SkeletonCategoryForm() {
  return (
    <View
      accessibilityLabel="Đang tải danh mục"
      accessibilityRole="progressbar"
      style={{ gap: spacing[4] }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 52,
        }}
      >
        <SkeletonBox
          width={44}
          height={44}
          borderRadius={radius.button}
          tone="s1"
        />
        <SkeletonBox width={120} height={18} borderRadius={8} tone="s3" />
        <SkeletonBox
          width={68}
          height={44}
          borderRadius={radius.button}
          tone="s2"
        />
      </View>

      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={radius.xl}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing[3],
          padding: spacing[4],
        }}
      >
        <SkeletonBox width={56} height={56} borderRadius={18} tone="s3" />
        <View style={{ flex: 1, gap: 8 }}>
          <SkeletonBox width={36} height={12} borderRadius={6} tone="s2" />
          <SkeletonBox
            width="100%"
            height={44}
            borderRadius={radius.input}
            tone="s2"
          />
        </View>
      </SkeletonBox>

      <SkeletonBox
        width="100%"
        height={48}
        borderRadius={radius.segment}
        tone="s2"
      />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[2] }}>
        {Array.from({ length: 12 }, (_, i) => (
          <SkeletonBox
            // biome-ignore lint/suspicious/noArrayIndexKey: khung xương tĩnh
            key={i}
            width="14%"
            height={48}
            borderRadius={radius.button}
            tone="s1"
            bordered
          />
        ))}
      </View>
    </View>
  );
}
