import {
  addMonths,
  type CheckpointListItem,
  monthOf,
  nowIso,
} from "@jars/core";
import { breakpoints } from "@jars/ui";
import {
  Button,
  DayHeader,
  dim,
  EmptyState,
  FAB_OFFSET,
  FAB_SIZE,
  MonthSwitcher,
  PageTransition,
  Pressable,
  scrollEndPadding,
  TransactionCard,
  TransactionRow,
  UiIcon,
  useJarsUi,
  useScrollColumnStyle,
  useWebScrollGutter,
} from "@jars/ui/components";
import { useFocusEffect, useRouter } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FlatList, Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { useCheckpoints, useLoanEntries, useMonth } from "../../data/queries";
import { useSyncStatus } from "../../sync/use-sync-status";
import { screenState } from "../../ui/screen-state";
import { firstCheckpointAt } from "../balance/balance-logic";
import { CheckpointRow } from "../balance/balance-parts";
import { BalanceSheet } from "../balance/balance-sheet";
import { IncomeSplitHost } from "../jars/income-split-sheet";
import { LoanEntryRow } from "./loan-entry-row";
import { MonthJarStrip } from "./month-jar-strip";
import { type DayGroup, groupByDay } from "./month-model";
import { DesktopDayBlock, SearchButton, SkeletonRows } from "./month-parts";
import {
  DesktopSummary,
  MobileMonthSummary,
  MobilePinnedSummary,
  SkeletonDesktopSummary,
  SkeletonSummary,
} from "./month-summary";
import { resolvePinnedVisibility } from "./month-summary-logic";
import { isSearchShortcut } from "./search-shortcut";
import { useHideBalance } from "./use-hide-balance";

export interface MonthScreenProps {
  /**
   * Slot cột phải của desktop (A-07 gắn form thêm/sửa vào đây). Không truyền →
   * danh sách chiếm toàn bộ chiều rộng.
   */
  sidePanel?: ReactNode;
  /** Id giao dịch đang mở trong panel (tô nền hàng). */
  selectedId?: string | undefined;
  /**
   * Ghi đè khi bấm một hàng / nút thêm (desktop A-07 mở panel thay vì điều hướng).
   * Mặc định: mobile và desktop đều điều hướng tới `/giao-dich/<id>` hoặc `/giao-dich/new`.
   */
  onOpenTransaction?: ((id: string, month: string) => void) | undefined;
  onAddTransaction?: ((month: string) => void) | undefined;
}

const PANEL_WIDTH = 360;

/** Màn Tháng (FR-1…FR-4): mobile một cột, web ≥ 1024 có thẻ 3 cột + slot panel. */
export function MonthScreen({
  sidePanel,
  selectedId,
  onOpenTransaction,
  onAddTransaction,
}: MonthScreenProps) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { palette } = useJarsUi();
  const scrollStyle = useScrollColumnStyle();
  const webGutter = useWebScrollGutter();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  // Có panel phải mà vùng danh sách hẹp (< ~1280px cửa sổ): bỏ cột ghi chú, thu nhỏ thẻ tổng.
  const compact = wide && sidePanel !== undefined && width < 1280;

  const [nowMonth] = useState(() => monthOf(nowIso()));
  const [month, setMonth] = useState(nowMonth);
  const { badge } = useSyncStatus();
  const listRef = useRef<FlatList<DayGroup>>(null);
  const summaryHeightRef = useRef(0);
  const [pinned, setPinned] = useState(false);
  const { hidden: hideBalance, toggle: toggleHideBalance } = useHideBalance();
  // biome-ignore lint/correctness/useExhaustiveDependencies: đổi tháng thì đặt lại trạng thái pin.
  useEffect(() => {
    summaryHeightRef.current = 0;
    setPinned(false);
  }, [month]);
  const query = useMonth(month);
  const data = query.data;
  const monthCheckpoints = useCheckpoints(month);
  const loanEntries = useLoanEntries(month);
  const allCheckpoints = useCheckpoints();
  const firstAt = useMemo(
    () => firstCheckpointAt(allCheckpoints.data),
    [allCheckpoints.data],
  );
  /** null = đóng; { editing: null } = chốt mới; { editing: cp } = sửa. */
  const [sheet, setSheet] = useState<{
    editing: CheckpointListItem | null;
  } | null>(null);
  const openNewCheckpoint = useCallback(() => setSheet({ editing: null }), []);
  const openCheckpoint = useCallback(
    (cp: CheckpointListItem) => setSheet({ editing: cp }),
    [],
  );

  const groups = useMemo(
    () =>
      data
        ? groupByDay(
            data.transactions,
            monthCheckpoints.data ?? [],
            loanEntries.data ?? [],
          )
        : [],
    [data, monthCheckpoints.data, loanEntries.data],
  );

  const open = useCallback(
    (id: string) => {
      if (onOpenTransaction) onOpenTransaction(id, month);
      else router.push({ pathname: "/giao-dich/[id]", params: { id, month } });
    },
    [onOpenTransaction, router, month],
  );
  const add = useCallback(() => {
    if (onAddTransaction) onAddTransaction(month);
    else
      router.push({
        pathname: "/giao-dich/[id]",
        params: { id: "new", month },
      });
  }, [onAddTransaction, router, month]);

  const openLoan = useCallback(
    (loanId: string) => {
      if (wide) {
        router.push({
          pathname: "/hu",
          params: { tab: "muon-no", loan: loanId },
        });
      } else {
        router.push(`/hu/muon-no/${loanId}`);
      }
    },
    [wide, router],
  );

  const openSearch = useCallback(() => router.push("/tim-kiem"), [router]);
  const openJars = useCallback(() => router.push("/hu"), [router]);
  const jarStrip = <MonthJarStrip month={month} onPressAll={openJars} />;

  // Web desktop: `/` hoặc Ctrl/⌘+K mở tìm kiếm (chỉ khi màn đang được xem).
  useFocusEffect(
    useCallback(() => {
      if (!wide) return undefined;
      const onKeyDown = (e: KeyboardEvent) => {
        const el = e.target instanceof HTMLElement ? e.target : null;
        if (!isSearchShortcut(e, el)) return;
        e.preventDefault();
        openSearch();
      };
      document.addEventListener("keydown", onKeyDown);
      return () => document.removeEventListener("keydown", onKeyDown);
    }, [wide, openSearch]),
  );

  const switcher = (
    <MonthSwitcher
      month={month}
      variant={wide ? "desktop" : "mobile"}
      compact={!wide}
      onPrev={() => setMonth(addMonths(month, -1))}
      onNext={() => setMonth(addMonths(month, 1))}
    />
  );

  const monthNumber = Number(month.split("-")[1]);

  const empty = (
    <EmptyState
      icon="savings"
      title={`Tháng ${monthNumber} chưa có giao dịch`}
      description="Ghi khoản đầu tiên, số dư và danh sách sẽ hiện ở đây."
      actionLabel="Thêm giao dịch"
      actionIcon="add"
      onAction={add}
    />
  );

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

  const listState = screenState({
    isPending: query.isPending,
    isError: query.isError,
    isFetching: query.isFetching,
    data,
    isEmpty: () => groups.length === 0,
  });

  const sheetNode = (
    <BalanceSheet
      visible={sheet !== null}
      editing={sheet?.editing ?? null}
      wide={wide}
      onClose={() => setSheet(null)}
    />
  );

  /* ---------------- Desktop ---------------- */
  if (wide) {
    return (
      <View
        style={{
          flex: 1,
          minHeight: 0,
          backgroundColor: palette.bg,
          paddingHorizontal: 24,
          paddingTop: 24,
          gap: 24,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          {switcher}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <SearchButton onPress={openSearch} bordered />
            <Button label="Thêm giao dịch" iconName="add" onPress={add} />
          </View>
        </View>

        {listState === "error" ? (
          errorBox
        ) : (
          <>
            {data ? (
              <DesktopSummary
                data={data}
                month={month}
                nowMonth={nowMonth}
                firstCheckpointAt={firstAt}
                compact={compact}
                hideBalance={hideBalance}
                onToggleHideBalance={toggleHideBalance}
                onCheckpoint={openNewCheckpoint}
              />
            ) : (
              <SkeletonDesktopSummary compact={compact} />
            )}
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                gap: sidePanel ? 24 - webGutter : 24,
                minHeight: 0,
              }}
            >
              <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
                {listState === "loading" ? (
                  <SkeletonRows />
                ) : (
                  <PageTransition
                    variant="content"
                    transitionKey={`${month}:ready`}
                    style={{ flex: 1, minHeight: 0 }}
                  >
                    <FlatList<DayGroup>
                      data={groups}
                      keyExtractor={(g) => g.key}
                      ListHeaderComponent={jarStrip}
                      renderItem={({ item }) => (
                        <DesktopDayBlock
                          group={item}
                          selectedId={selectedId}
                          compact={compact}
                          onOpen={open}
                          onOpenCheckpoint={openCheckpoint}
                          onOpenLoan={openLoan}
                        />
                      )}
                      ListEmptyComponent={
                        <View style={{ flex: 1, justifyContent: "center" }}>
                          {empty}
                        </View>
                      }
                      initialNumToRender={8}
                      windowSize={7}
                      style={scrollStyle}
                      contentContainerStyle={{
                        flexGrow: 1,
                        ...(webGutter > 0 ? { paddingRight: webGutter } : null),
                        paddingBottom: scrollEndPadding(),
                      }}
                    />
                  </PageTransition>
                )}
              </View>
              {sidePanel ? (
                <View
                  style={{
                    width: PANEL_WIDTH,
                    minHeight: 0,
                    paddingBottom: 24,
                  }}
                >
                  {sidePanel}
                </View>
              ) : null}
            </View>
          </>
        )}
        {sheetNode}
        <IncomeSplitHost />
      </View>
    );
  }

  /* ---------------- Mobile ---------------- */
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View
        style={{
          paddingTop: insets.top + 12,
          paddingBottom: 8,
          paddingHorizontal: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        {/* Đệm trái bằng nút tìm kiếm bên phải để tiêu đề tháng nằm giữa màn. */}
        <View style={{ width: dim.touch }} />
        <View style={{ flex: 1, minWidth: 0 }}>{switcher}</View>
        <SearchButton onPress={openSearch} />
      </View>

      {listState === "error" ? (
        errorBox
      ) : listState === "loading" ? (
        <View style={{ paddingHorizontal: 16, gap: 16, paddingTop: 8 }}>
          <SkeletonSummary />
          <SkeletonRows />
        </View>
      ) : data ? (
        <View style={{ flex: 1, minHeight: 0, position: "relative" }}>
          <PageTransition
            variant="content"
            transitionKey={`${month}:ready`}
            style={{ flex: 1, minHeight: 0 }}
          >
            <FlatList<DayGroup>
              ref={listRef}
              data={groups}
              keyExtractor={(g) => g.key}
              renderItem={({ item }) => (
                <MobileDayBlock
                  group={item}
                  onOpen={open}
                  onOpenCheckpoint={openCheckpoint}
                  onOpenLoan={openLoan}
                />
              )}
              ListHeaderComponent={
                <>
                  <MobileMonthSummary
                    data={data}
                    month={month}
                    nowMonth={nowMonth}
                    firstCheckpointAt={firstAt}
                    syncStatus={badge.status}
                    syncLabel={badge.label}
                    hideBalance={hideBalance}
                    onToggleHideBalance={toggleHideBalance}
                    onCheckpoint={openNewCheckpoint}
                    onLayout={(h) => {
                      summaryHeightRef.current = h;
                    }}
                  />
                  {jarStrip}
                </>
              }
              ListEmptyComponent={
                <View style={{ flex: 1, justifyContent: "center" }}>
                  {empty}
                </View>
              }
              initialNumToRender={8}
              windowSize={7}
              maxToRenderPerBatch={8}
              scrollEventThrottle={16}
              onScroll={(e) => {
                const y = e.nativeEvent.contentOffset.y;
                setPinned((prev) =>
                  resolvePinnedVisibility({
                    scrollY: y,
                    summaryHeight: summaryHeightRef.current,
                    currentlyPinned: prev,
                    hasContent: groups.length > 0,
                  }),
                );
              }}
              style={scrollStyle}
              contentContainerStyle={{
                flexGrow: 1,
                paddingHorizontal: 16,
                paddingTop: 8,
                // Nút + nổi đè lên góc dưới: hàng cuối luôn nằm hẳn trên nó.
                paddingBottom: scrollEndPadding({ fab: true }),
              }}
            />
          </PageTransition>
          <MobilePinnedSummary
            visible={pinned && groups.length > 0}
            data={data}
            month={month}
            nowMonth={nowMonth}
            firstCheckpointAt={firstAt}
            hideBalance={hideBalance}
            onToggleHideBalance={toggleHideBalance}
            onPressTop={() =>
              listRef.current?.scrollToOffset({ offset: 0, animated: true })
            }
          />
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Thêm giao dịch"
        onPress={add}
        style={({ pressed }) => ({
          position: "absolute",
          right: FAB_OFFSET,
          bottom: FAB_OFFSET,
          width: FAB_SIZE,
          height: FAB_SIZE,
          borderRadius: 20,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: palette.acc,
          opacity: pressed ? 0.85 : 1,
          shadowColor: "#000",
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 10 },
          elevation: 8,
        })}
      >
        <UiIcon name="add" size={30} color="accTx" />
      </Pressable>
      {sheetNode}
      <IncomeSplitHost />
    </View>
  );
}

function MobileDayBlock({
  group,
  onOpen,
  onOpenCheckpoint,
  onOpenLoan,
}: {
  group: DayGroup;
  onOpen: (id: string) => void;
  onOpenCheckpoint: (checkpoint: CheckpointListItem) => void;
  onOpenLoan: (loanId: string) => void;
}) {
  return (
    <View style={{ paddingBottom: 14 }}>
      <DayHeader label={group.label} total={group.totalText} />
      <TransactionCard>
        {group.entries.map((e, i) =>
          e.kind === "tx" ? (
            <TransactionRow
              key={e.key}
              first={i === 0}
              categoryName={e.item.row.category.name}
              icon={e.item.row.category.icon ?? ""}
              color={e.item.row.category.color ?? ""}
              note={e.item.row.note}
              time={e.item.time}
              amountText={e.item.amountText}
              type={e.item.row.category.type}
              onPress={() => onOpen(e.item.row.id)}
            />
          ) : e.kind === "loan" ? (
            <LoanEntryRow
              key={e.key}
              first={i === 0}
              item={e.item}
              onPress={() => onOpenLoan(e.item.entry.loanId)}
            />
          ) : (
            <CheckpointRow
              key={e.key}
              first={i === 0}
              item={e.item}
              onPress={() => onOpenCheckpoint(e.item.checkpoint)}
            />
          ),
        )}
      </TransactionCard>
    </View>
  );
}
