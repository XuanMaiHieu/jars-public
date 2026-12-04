import type {
  InvestmentAsset,
  InvestmentOverview,
  InvestmentProduct,
  InvestmentProvider,
  InvestmentSeriesPoint,
  InvestmentSeriesRange,
} from "@jars/core";
import { spacing } from "@jars/ui";
import {
  EmptyState,
  PageTransition,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import type { PriceResult } from "../../data/price-api";
import { TotalAssetsChart } from "./investments-charts";
import {
  buildPriceStatusBanner,
  type PriceBoardModel,
  type SilverPriceBoardModel,
} from "./investments-logic";
import {
  InvestmentsSkeleton,
  PositionsDesktopTable,
  PriceStatusNotice,
  TotalAssetsHeroCard,
} from "./investments-parts";
import { GoldPriceBoardDesktopCard } from "./investments-price-board-desktop";

/** Giao diện desktop cho tab Đầu tư (`V2DesktopDauTu`). */
export function InvestmentsDesktopView({
  topInset,
  padLeft,
  padRight,
  state,
  overview,
  overviewErrorMessage,
  quotes,
  priceBoard,
  silverPriceBoard,
  priceAsset,
  onChangePriceAsset,
  range,
  points,
  canRefreshPrices,
  priceError,
  refreshPending,
  retryingPrices,
  canSell,
  onChangeRange,
  onRefresh,
  onRetryOverview,
  onRetryPrices,
  onOpenForm,
  onOpenDetail,
}: {
  topInset: number;
  padLeft: number;
  padRight: number;
  state: "loading" | "error" | "ready" | "empty";
  overview: InvestmentOverview | undefined;
  overviewErrorMessage: string;
  quotes: readonly PriceResult[];
  priceBoard: PriceBoardModel;
  silverPriceBoard: SilverPriceBoardModel;
  priceAsset: InvestmentAsset;
  onChangePriceAsset: (a: InvestmentAsset) => void;
  range: InvestmentSeriesRange;
  points: readonly InvestmentSeriesPoint[];
  canRefreshPrices: boolean;
  priceError: boolean;
  refreshPending: boolean;
  retryingPrices: boolean;
  canSell: boolean;
  onChangeRange: (r: InvestmentSeriesRange) => void;
  onRefresh: () => void;
  onRetryOverview: () => void;
  onRetryPrices: () => void;
  onOpenForm: (
    mode: "mua" | "ban",
    target?: { product: InvestmentProduct; provider: InvestmentProvider },
  ) => void;
  onOpenDetail: (id: string) => void;
}) {
  const { palette } = useJarsUi();
  const banner = overview
    ? buildPriceStatusBanner(overview, quotes, {
        canRefreshPrices,
        priceError,
      })
    : null;

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View
        style={{
          paddingTop: topInset + spacing[6],
          paddingBottom: spacing[4],
          paddingLeft: padLeft,
          paddingRight: padRight,
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <View>
          <UiText
            size={26}
            lineHeight={32}
            weight={700}
            accessibilityRole="header"
          >
            Đầu tư
          </UiText>
          {banner && !banner.warning ? (
            <UiText size={13} weight={600} color="tx3">
              {banner.message}
            </UiText>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {canRefreshPrices ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Làm mới giá vàng"
              disabled={refreshPending}
              onPress={onRefresh}
              style={({ pressed, hovered }) => ({
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: palette.bd,
                backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                opacity: refreshPending ? 0.55 : 1,
              })}
            >
              <UiIcon name="refresh" size={20} color="tx" />
              <UiText size={14} weight={700}>
                Làm mới giá
              </UiText>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Bán vàng"
            accessibilityState={{ disabled: !canSell }}
            disabled={!canSell}
            onPress={() => onOpenForm("ban")}
            style={({ pressed, hovered }) => ({
              minHeight: 44,
              paddingHorizontal: 14,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: palette.bd,
              backgroundColor: pressed || hovered ? palette.s2 : palette.s1,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              opacity: canSell ? 1 : 0.45,
            })}
          >
            <UiIcon name="remove" size={20} color="tx" />
            <UiText size={14} weight={700}>
              Bán
            </UiText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mua"
            onPress={() => onOpenForm("mua")}
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 16,
              borderRadius: 14,
              backgroundColor: palette.acc,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              opacity: pressed ? 0.88 : 1,
            })}
          >
            <UiIcon name="add" size={20} color="accTx" />
            <UiText size={14} weight={700} color="accTx">
              Mua
            </UiText>
          </Pressable>
        </View>
      </View>

      <ScrollColumn
        contentContainerStyle={{
          paddingLeft: padLeft,
          paddingRight: padRight,
          paddingBottom: spacing[6],
          gap: 20,
        }}
      >
        {state === "loading" ? (
          <InvestmentsSkeleton />
        ) : state === "error" ? (
          <EmptyState
            tone="error"
            icon="cloud_off"
            title="Không tải được dữ liệu đầu tư"
            description={overviewErrorMessage}
            actionLabel="Thử lại"
            actionIcon="refresh"
            onAction={onRetryOverview}
          />
        ) : overview ? (
          <PageTransition variant="content" transitionKey="invest-desktop">
            <View style={{ gap: spacing[5] }}>
              <TotalAssetsHeroCard overview={overview} wide />
              <TotalAssetsChart
                range={range}
                onChangeRange={onChangeRange}
                points={points}
                wide
              />

              <GoldPriceBoardDesktopCard
                board={priceBoard}
                silverBoard={silverPriceBoard}
                asset={priceAsset}
                onChangeAsset={onChangePriceAsset}
                onSelectCell={(mode, product, provider) =>
                  onOpenForm(mode, { product, provider })
                }
              />

              {overview.positions.length === 0 ? (
                <EmptyState
                  icon="trending_up"
                  title="Chưa có vị thế nào"
                  description="Ghi lần mua vàng hoặc bạc đầu tiên để theo dõi giá trị theo ngày và lãi/lỗ."
                  actionLabel="Mua"
                  actionIcon="add"
                  onAction={() => onOpenForm("mua")}
                />
              ) : (
                <PositionsDesktopTable
                  overview={overview}
                  quotes={quotes}
                  onSelectPosition={onOpenDetail}
                />
              )}

              {banner?.warning ? (
                <PriceStatusNotice
                  overview={overview}
                  quotes={quotes}
                  canRefreshPrices={canRefreshPrices}
                  priceError={priceError}
                  refreshing={retryingPrices}
                  onRetry={onRetryPrices}
                />
              ) : null}

              <UiText size={12} color="tx3">
                Tiền mặt = Số dư ở Tháng và Hũ. Mua vàng/bạc lấy từ hũ Tăng
                trưởng, không tính là chi tiêu; bán thì tiền về Tăng trưởng.
                Vàng tính theo chỉ, bạc theo lượng.
              </UiText>
            </View>
          </PageTransition>
        ) : null}
      </ScrollColumn>
    </View>
  );
}
