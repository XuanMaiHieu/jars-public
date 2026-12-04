import type { InvestmentOverview } from "@jars/core";
import {
  Pressable,
  SkeletonBox,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import type { PriceResult } from "../../data/price-api";
import { mixHex } from "../jars/jar-shared";
import { buildPriceStatusBanner } from "./investments-logic";

export { TotalAssetsHeroCard } from "./investments-hero-card";
export { PositionMobileCard } from "./investments-position-card";
export { PositionsDesktopTable } from "./investments-positions-table";

/** Dòng hoặc hộp cảnh báo trạng thái giá vàng (`stale` / lỗi → `warn` + nút Thử lại khi hỗ trợ). */
export function PriceStatusNotice({
  overview,
  quotes,
  canRefreshPrices = true,
  priceError = false,
  refreshing,
  onRetry,
}: {
  overview: InvestmentOverview;
  quotes: readonly PriceResult[];
  canRefreshPrices?: boolean;
  priceError?: boolean;
  refreshing: boolean;
  onRetry: () => void;
}) {
  const { palette } = useJarsUi();
  const banner = buildPriceStatusBanner(overview, quotes, {
    canRefreshPrices,
    priceError,
  });
  if (!banner) return null;

  if (banner.warning) {
    return (
      <View
        accessibilityRole="alert"
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingVertical: 10,
          paddingHorizontal: 12,
          borderRadius: 14,
          backgroundColor: mixHex(palette.warn, palette.s1, 0.09),
          borderWidth: 1,
          borderColor: mixHex(palette.warn, palette.bd, 0.4),
        }}
      >
        <UiIcon
          name={banner.stale ? "schedule" : "cloud_off"}
          size={20}
          color="warn"
        />
        <UiText size={13} weight={700} style={{ flex: 1 }}>
          {banner.message}
        </UiText>
        {banner.canRetry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Thử lại"
            disabled={refreshing}
            onPress={onRetry}
            style={({ pressed }) => ({
              minWidth: 44,
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 10,
              backgroundColor: pressed ? palette.s3 : palette.s2,
              alignItems: "center",
              justifyContent: "center",
              opacity: refreshing ? 0.5 : 1,
            })}
          >
            <UiText size={13} weight={700} color="acc">
              Thử lại
            </UiText>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <UiText size={12} color="tx3" style={{ paddingHorizontal: 4 }}>
      {banner.message}
    </UiText>
  );
}

export function InvestmentsSkeleton() {
  return (
    <View
      accessibilityLabel="Đang tải"
      accessibilityRole="progressbar"
      style={{ gap: 12 }}
    >
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={22}
        style={{ padding: 16, gap: 10 }}
      >
        <SkeletonBox width="40%" height={13} borderRadius={6} tone="s2" />
        <SkeletonBox width="68%" height={36} borderRadius={8} tone="s3" />
        <SkeletonBox width="100%" height={8} borderRadius={999} tone="s2" />
      </SkeletonBox>
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={20}
        style={{ height: 180 }}
      />
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={20}
        style={{ padding: 14, gap: 10 }}
      >
        <SkeletonBox width="56%" height={16} borderRadius={6} tone="s3" />
        <SkeletonBox width="100%" height={46} borderRadius={12} tone="s2" />
      </SkeletonBox>
    </View>
  );
}

export function InvestmentDetailSkeleton() {
  return (
    <View
      accessibilityLabel="Đang tải"
      accessibilityRole="progressbar"
      style={{ gap: 12 }}
    >
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={22}
        style={{ padding: 16, gap: 12 }}
      >
        <SkeletonBox width="45%" height={12} borderRadius={5} tone="s2" />
        <SkeletonBox width="62%" height={34} borderRadius={8} tone="s3" />
        <SkeletonBox width="100%" height={90} borderRadius={14} tone="s2" />
      </SkeletonBox>
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={20}
        style={{ height: 170 }}
      />
    </View>
  );
}
