import { formatVnd, type StatsPeriod } from "@jars/core";
import { breakpoints } from "@jars/ui";
import {
  EmptyState,
  fontSize,
  PageTransition,
  ScrollColumn,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { useMonth, useStats } from "../../data/queries";
import { screenState } from "../../ui/screen-state";
import { openingShort } from "../balance/balance-logic";
import {
  buildCards,
  buildChartData,
  buildHead,
  buildTopRows,
  canGoNext,
  columnAriaLabels,
  fallbackPeriodLabels,
  isEmptyPeriod,
  periodLabels,
  resolveSelection,
  selectionInfo,
  shiftAnchor,
  TOP_LIMIT_DESKTOP,
  TOP_LIMIT_MOBILE,
  todayVn,
  topCategorySearchParams,
  xAxisLabels,
} from "./stats-logic";
import {
  ChartCard,
  PeriodNav,
  PeriodTabs,
  StatCards,
  StatsSkeleton,
  TopList,
} from "./stats-parts";
import { useStatsCategories } from "./use-stats-categories";

/** Cửa sổ ≥ giá trị này thì biểu đồ và "Chi nhiều nhất" nằm cạnh nhau (sidebar 240 + lề). */
const SIDE_BY_SIDE_MIN_WIDTH = 1280;
const TOP_COLUMN_WIDTH = 340;

/** Màn Thống kê (PRD-02 §3): biểu đồ đường Tuần / Tháng / Năm. */
export function StatsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { palette } = useJarsUi();
  const desktop = Platform.OS === "web" && width >= breakpoints.desktop;
  const sideBySide = desktop && width >= SIDE_BY_SIDE_MIN_WIDTH;

  const [today] = useState(() => todayVn());
  const [period, setPeriodState] = useState<StatsPeriod>("month");
  const [anchor, setAnchor] = useState(today);
  const [picked, setPicked] = useState<number | null>(null);

  const query = useStats(period, anchor);
  const categories = useStatsCategories();
  const stats = query.data;
  // Ô thứ 4 của kỳ Tháng là Số dư của tháng đang xem.
  const monthSummary = useMonth(anchor.slice(0, 7)).data?.summary;
  const balance = useMemo(
    () =>
      monthSummary
        ? {
            closing: monthSummary.closing,
            openingText: openingShort(monthSummary),
          }
        : null,
    [monthSummary],
  );

  const setPeriod = useCallback((p: StatsPeriod) => {
    setPeriodState(p);
    setPicked(null);
  }, []);
  const go = useCallback(
    (delta: number) => {
      setAnchor((a) => shiftAnchor(period, a, delta));
      setPicked(null);
    },
    [period],
  );
  const next = canGoNext(period, anchor, today);

  const range = stats?.range;
  const openCategory = useCallback(
    (categoryId: string) => {
      if (!range) return;
      router.push({
        pathname: "/tim-kiem",
        params: topCategorySearchParams(categoryId, range),
      });
    },
    [router, range],
  );

  const view = useMemo(() => {
    if (!stats) return null;
    const count = stats.buckets.length;
    const selected = resolveSelection(picked, stats.todayIndex, count);
    const data = buildChartData(period, stats);
    return {
      labels: periodLabels(period, stats, today),
      head: buildHead(period, stats, today),
      data,
      xLabels: xAxisLabels(period, count, desktop),
      columnLabels: columnAriaLabels(period, stats),
      selected,
      info: selectionInfo(period, stats, data, selected),
      cards: buildCards(period, stats, balance),
      top: buildTopRows(
        stats,
        categories,
        desktop ? TOP_LIMIT_DESKTOP : TOP_LIMIT_MOBILE,
      ),
      totalText: `Tổng ${formatVnd(stats.totals.expense)}`,
      empty: isEmptyPeriod(stats),
    };
  }, [stats, period, picked, today, desktop, categories, balance]);

  const state = screenState({
    isPending: query.isPending,
    isError: query.isError,
    isFetching: query.isFetching,
    data: stats,
  });

  const errorBox = (
    <View style={{ flex: 1, justifyContent: "center", paddingVertical: 24 }}>
      <EmptyState
        tone="error"
        icon="cloud_off"
        title="Không tải được dữ liệu"
        description={userMessage(query.error)}
        actionLabel="Thử lại"
        actionIcon="refresh"
        onAction={() => {
          void query.refetch();
        }}
      />
    </View>
  );

  const labels = view?.labels ?? fallbackPeriodLabels(period, anchor, today);

  const nav = (
    <PeriodNav
      title={labels.title}
      subtitle={labels.subtitle}
      canNext={next}
      onPrev={() => go(-1)}
      onNext={() => go(1)}
      desktop={desktop}
    />
  );

  const content =
    state === "error" ? (
      errorBox
    ) : view && state !== "loading" ? (
      <PageTransition
        variant="content"
        transitionKey={`${period}:${anchor}:ready`}
      >
        <View style={{ gap: desktop ? 20 : 14 }}>
          {desktop ? <StatCards cards={view.cards} desktop /> : null}
          <View
            style={{
              flexDirection: sideBySide ? "row" : "column",
              gap: desktop ? 20 : 14,
              alignItems: "flex-start",
            }}
          >
            <View
              style={{
                flex: sideBySide ? 1 : undefined,
                width: sideBySide ? undefined : "100%",
                minWidth: 0,
              }}
            >
              <ChartCard
                head={view.head}
                data={view.data}
                xLabels={view.xLabels}
                columnLabels={view.columnLabels}
                selected={view.selected}
                onSelect={setPicked}
                info={view.info}
                empty={view.empty}
                desktop={desktop}
              />
            </View>
            {desktop ? null : <StatCards cards={view.cards} desktop={false} />}
            <View style={{ width: sideBySide ? TOP_COLUMN_WIDTH : "100%" }}>
              <TopList
                rows={view.top}
                totalText={view.totalText}
                desktop={desktop}
                onOpenCategory={openCategory}
              />
            </View>
          </View>
        </View>
      </PageTransition>
    ) : (
      <StatsSkeleton desktop={desktop} />
    );

  /* ---------------- Desktop ---------------- */
  if (desktop) {
    return (
      <View
        style={{
          flex: 1,
          minHeight: 0,
          backgroundColor: palette.bg,
          paddingTop: 24,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            paddingHorizontal: 24,
            paddingBottom: 20,
          }}
        >
          {nav}
          <PeriodTabs value={period} onChange={setPeriod} width={300} />
        </View>
        <ScrollColumn
          contentContainerStyle={{
            paddingHorizontal: 24,
            gap: 20,
          }}
        >
          {content}
        </ScrollColumn>
      </View>
    );
  }

  /* ---------------- Mobile ---------------- */
  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}>
      <View
        style={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 16,
          gap: 12,
        }}
      >
        <View style={{ height: 44, justifyContent: "center" }}>
          <UiText
            size={fontSize.title}
            weight={700}
            align="center"
            accessibilityRole="header"
          >
            Thống kê
          </UiText>
        </View>
        <PeriodTabs value={period} onChange={setPeriod} />
        {nav}
      </View>
      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          gap: 14,
        }}
      >
        {content}
      </ScrollColumn>
    </View>
  );
}
