import {
  addDays,
  type InvestmentAsset,
  type InvestmentProduct,
  type InvestmentProvider,
  type InvestmentSeriesRange,
  nowIso,
  toVnIso,
} from "@jars/core";
import { breakpoints, spacing } from "@jars/ui";
import {
  EmptyState,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import {
  canRefreshPrices,
  useAssetPrices,
  useInvestmentOverview,
  useInvestmentPrices,
  useInvestmentSeries,
  useRefreshInvestmentPrices,
} from "../../data/investment-queries";
import { refreshPricesToastAction } from "../../data/price-api";
import { screenState } from "../../ui/screen-state";
import { TotalAssetsChart } from "./investments-charts";
import {
  buildOverviewHeroModel,
  buildPriceBoard,
  buildSilverPriceBoard,
  yesterdayPriceQueryRange,
} from "./investments-logic";
import {
  InvestmentsMobilePositionsSection,
  InvestmentsMobileTradeBar,
} from "./investments-mobile-sections";
import {
  InvestmentsSkeleton,
  PriceStatusNotice,
  TotalAssetsHeroCard,
} from "./investments-parts";
import { GoldPriceBoardMobileCard } from "./investments-price-board";
import { InvestmentsDesktopView } from "./investments-screen-desktop";

/** Tab Đầu tư (`V2DauTu` + `V2DesktopDauTu`). */
export function InvestmentsScreen() {
  const router = useRouter();
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  const [range, setRange] = useState<InvestmentSeriesRange>("3m");
  const [priceAsset, setPriceAsset] = useState<InvestmentAsset>("gold");
  const overviewQuery = useInvestmentOverview();
  const seriesQuery = useInvestmentSeries(range);
  const pricesQuery = useInvestmentPrices();
  const refreshMutation = useRefreshInvestmentPrices();

  const overview = overviewQuery.data;
  const todayVn = overview?.today ?? toVnIso(nowIso()).slice(0, 10);
  const yesterdayVn = addDays(todayVn, -1);
  const yesterdayPricesQuery = useAssetPrices(
    yesterdayPriceQueryRange(yesterdayVn),
  );
  const quotes = pricesQuery.data?.quotes ?? [];
  const points = seriesQuery.data?.points ?? [];
  const priceBoard = useMemo(
    () =>
      buildPriceBoard(
        quotes,
        yesterdayPricesQuery.data ?? [],
        overview?.positions ?? [],
        { todayVn },
      ),
    [quotes, yesterdayPricesQuery.data, overview?.positions, todayVn],
  );
  const silverPriceBoard = useMemo(
    () =>
      buildSilverPriceBoard(
        quotes,
        yesterdayPricesQuery.data ?? [],
        overview?.positions ?? [],
        { todayVn },
      ),
    [quotes, yesterdayPricesQuery.data, overview?.positions, todayVn],
  );
  const state = screenState({
    isPending: overviewQuery.isPending,
    isError: overviewQuery.isError,
    isFetching: overviewQuery.isFetching,
    data: overview,
  });

  const canSell = overview?.positions.some((p) => p.heldMilli > 0) ?? false;

  const handleRefresh = () => {
    if (!canRefreshPrices || refreshMutation.isPending) return;
    refreshMutation.mutate(undefined, {
      onSuccess: (res) => {
        const action = refreshPricesToastAction(canRefreshPrices, res);
        if (action === "throttled") {
          showToast("Vừa cập nhật, thử lại sau ít phút");
        } else if (action === "updated") {
          showToast({ message: "Đã cập nhật giá", tone: "success" });
        }
      },
      onError: (e) => {
        showToast({ message: userMessage(e), tone: "error" });
      },
    });
  };

  const handleRetryPrices = () => {
    if (pricesQuery.isError) {
      void pricesQuery.refetch();
      return;
    }
    handleRefresh();
  };
  const retryingPrices = refreshMutation.isPending || pricesQuery.isFetching;

  const openForm = (
    mode: "mua" | "ban",
    target?: { product: InvestmentProduct; provider: InvestmentProvider },
  ) => {
    router.push({
      pathname: "/dau-tu/ghi",
      params: {
        mode,
        ...(target
          ? { product: target.product, provider: target.provider }
          : { asset: priceAsset }),
      },
    });
  };
  const openDetail = (id: string) => {
    router.push(`/dau-tu/${id}`);
  };

  const padH = wide ? spacing[6] : spacing[4];
  const padLeft = Math.max(insets.left, padH);
  const padRight = Math.max(insets.right, padH);

  if (wide) {
    return (
      <InvestmentsDesktopView
        topInset={insets.top}
        padLeft={padLeft}
        padRight={padRight}
        state={state}
        overview={overview}
        overviewErrorMessage={
          overviewQuery.isError ? userMessage(overviewQuery.error) : ""
        }
        quotes={quotes}
        priceBoard={priceBoard}
        silverPriceBoard={silverPriceBoard}
        priceAsset={priceAsset}
        onChangePriceAsset={setPriceAsset}
        range={range}
        points={points}
        canRefreshPrices={canRefreshPrices}
        priceError={pricesQuery.isError}
        refreshPending={refreshMutation.isPending}
        retryingPrices={retryingPrices}
        canSell={canSell}
        onChangeRange={setRange}
        onRefresh={handleRefresh}
        onRetryOverview={() => void overviewQuery.refetch()}
        onRetryPrices={handleRetryPrices}
        onOpenForm={openForm}
        onOpenDetail={openDetail}
      />
    );
  }

  /* ---------------- Mobile ---------------- */
  const heroModel = overview ? buildOverviewHeroModel(overview) : null;

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View
        style={{
          paddingTop: insets.top + spacing[3],
          paddingBottom: spacing[2],
          paddingLeft: padLeft,
          paddingRight: padRight,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <UiText
          size={22}
          lineHeight={44}
          weight={700}
          accessibilityRole="header"
        >
          Đầu tư
        </UiText>
        {canRefreshPrices ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Làm mới giá vàng"
            disabled={refreshMutation.isPending}
            onPress={handleRefresh}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: pressed ? palette.s2 : palette.s1,
              alignItems: "center",
              justifyContent: "center",
              opacity: refreshMutation.isPending ? 0.55 : 1,
            })}
          >
            <UiIcon name="refresh" size={22} color="tx" />
          </Pressable>
        ) : null}
      </View>

      <ScrollColumn
        contentContainerStyle={{
          paddingLeft: padLeft,
          paddingRight: padRight,
          paddingBottom: spacing[4],
          gap: 12,
        }}
      >
        {state === "loading" ? (
          <InvestmentsSkeleton />
        ) : state === "error" ? (
          <EmptyState
            tone="error"
            icon="cloud_off"
            title="Không tải được dữ liệu đầu tư"
            description={userMessage(overviewQuery.error)}
            actionLabel="Thử lại"
            actionIcon="refresh"
            onAction={() => void overviewQuery.refetch()}
          />
        ) : overview ? (
          <>
            <TotalAssetsHeroCard overview={overview} />
            <TotalAssetsChart
              range={range}
              onChangeRange={setRange}
              points={points}
            />

            <GoldPriceBoardMobileCard
              board={priceBoard}
              silverBoard={silverPriceBoard}
              asset={priceAsset}
              onChangeAsset={setPriceAsset}
              onSelectShop={(product, provider) =>
                openForm("mua", { product, provider })
              }
            />

            <InvestmentsMobilePositionsSection
              overview={overview}
              heroModel={heroModel}
              quotes={quotes}
              onOpenForm={openForm}
              onOpenDetail={openDetail}
            />

            <PriceStatusNotice
              overview={overview}
              quotes={quotes}
              canRefreshPrices={canRefreshPrices}
              priceError={pricesQuery.isError}
              refreshing={retryingPrices}
              onRetry={handleRetryPrices}
            />
            <UiText size={12} color="tx3" style={{ paddingHorizontal: 4 }}>
              Tiền mặt = Số dư ở tab Tháng và Hũ. Mua vàng lấy từ hũ Tăng
              trưởng, không tính là chi tiêu.
            </UiText>
          </>
        ) : null}
      </ScrollColumn>

      <InvestmentsMobileTradeBar
        padLeft={padLeft}
        canSell={canSell}
        onOpenForm={openForm}
      />
    </View>
  );
}
