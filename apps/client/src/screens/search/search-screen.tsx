import { monthOf, nowIso, toVnIso } from "@jars/core";
import { breakpoints } from "@jars/ui";
import {
  EmptyState,
  PageTransition,
  scrollEndPadding,
  UiText,
  useJarsUi,
  useScrollColumnStyle,
  useToast,
  useWebScrollGutter,
} from "@jars/ui/components";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { flattenSearchPages, useSearch } from "../../data/queries";
import { DesktopShell } from "../../navigation/desktop-shell";
import { SkeletonRows } from "../month/month-parts";
import { TransactionFormContainer } from "../transaction-form";
import {
  FILTER_TITLES,
  type FilterKind,
  FilterPanel,
  FilterPopover,
  FilterSheet,
} from "./search-filters";
import {
  CLEAR_FILTERS_PATCH,
  type FilterPatch,
  groupSearchByDay,
  mergeFilters,
  type SearchDayGroup,
  searchSummaryText,
} from "./search-logic";
import {
  activeFilterCount,
  chipLabels,
  filtersToParamsPatch,
  filtersToQuery,
  paramsToFilters,
} from "./search-params";
import {
  BackButton,
  ClearFiltersChip,
  FilterChip,
  NoResults,
  SearchDayBlock,
  SearchField,
  SummaryLine,
} from "./search-parts";
import { useDebouncedValue } from "./use-debounced-value";
import { useSearchCategories } from "./use-search-categories";

const DEBOUNCE_MS = 250;
const SIDE_PANEL_WIDTH = 360;
const FILTER_KINDS: readonly FilterKind[] = ["type", "date", "cat", "amount"];

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Màn Tìm kiếm `/tim-kiem` (PRD-03 §4): mobile một cột, web ≥ 1024 có sidebar + panel sửa. */
export function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { palette } = useJarsUi();
  const { showToast } = useToast();
  const scrollStyle = useScrollColumnStyle();
  const webGutter = useWebScrollGutter();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  const params = useLocalSearchParams();
  const filters = paramsToFilters(params);
  const [today] = useState(() => toVnIso(nowIso()).slice(0, 10));

  // Chữ gõ cập nhật ngay; truy vấn và URL đợi 250 ms.
  const [text, setText] = useState(filters.text);
  const debouncedText = useDebouncedValue(text, DEBOUNCE_MS);
  const urlText = useRef(filters.text);
  urlText.current = filters.text;
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  useEffect(() => {
    if (debouncedText === urlText.current) return;
    router.setParams(
      filtersToParamsPatch({ ...filtersRef.current, text: debouncedText }),
    );
  }, [debouncedText, router]);

  const applyFilters = useCallback(
    (patch: FilterPatch) => {
      router.setParams(
        filtersToParamsPatch(mergeFilters(filtersRef.current, patch)),
      );
    },
    [router],
  );
  const clearFilters = useCallback(
    () => applyFilters(CLEAR_FILTERS_PATCH),
    [applyFilters],
  );

  const search = useSearch(
    filtersToQuery({ ...filters, text: debouncedText }, today),
  );
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = search;
  const flat = flattenSearchPages(search.data?.pages);
  const groups = useMemo(() => groupSearchByDay(flat.items), [flat.items]);
  const queryText = debouncedText.trim();

  // Lỗi tải: toast tiếng Việt.
  const errorStamp = search.errorUpdatedAt;
  useEffect(() => {
    if (errorStamp > 0 && search.error) {
      showToast({ message: userMessage(search.error), tone: "error" });
    }
  }, [errorStamp, search.error, showToast]);

  const { categories, usage } = useSearchCategories();
  const categoryName = useCallback(
    (id: string) => categories.find((c) => c.id === id)?.name,
    [categories],
  );
  const labels = chipLabels(filters, categoryName, today);

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);

  /* ---------- Bộ lọc đang mở ---------- */
  const [openFilter, setOpenFilter] = useState<FilterKind | null>(null);
  const closeFilter = useCallback(() => setOpenFilter(null), []);
  const [chipRects, setChipRects] = useState<Partial<Record<FilterKind, Rect>>>(
    {},
  );
  const [rowTop, setRowTop] = useState(0);
  const [rowLeft, setRowLeft] = useState(0);
  const [mainWidth, setMainWidth] = useState(0);

  /* ---------- Desktop: giao dịch đang sửa ở panel phải ---------- */
  const [selected, setSelected] = useState<{
    id: string;
    month: string;
  } | null>(null);
  const openRow = useCallback(
    (id: string, occurredAt: string) => {
      const month = monthOf(occurredAt);
      if (wide) setSelected({ id, month });
      else router.push({ pathname: "/giao-dich/[id]", params: { id, month } });
    },
    [wide, router],
  );

  // Web desktop: Esc đóng bộ lọc → đóng panel sửa → xoá chữ → quay lại.
  const escState = useRef({ openFilter, text, hasSelected: false });
  escState.current = { openFilter, text, hasSelected: selected !== null };
  useEffect(() => {
    if (!wide) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing) return;
      const s = escState.current;
      if (s.openFilter !== null) setOpenFilter(null);
      else if (s.hasSelected) setSelected(null);
      else if (s.text !== "") setText("");
      else goBack();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [wide, goBack]);

  const chips = FILTER_KINDS.map((kind) => {
    const active =
      kind === "type"
        ? filters.type !== "all"
        : kind === "date"
          ? filters.date !== "all"
          : kind === "cat"
            ? filters.categoryIds.length > 0
            : filters.minAmount !== undefined ||
              filters.maxAmount !== undefined;
    const label =
      kind === "type"
        ? labels.type
        : kind === "date"
          ? labels.date
          : kind === "cat"
            ? labels.category
            : labels.amount;
    return { kind, active, label };
  });
  const anyFilter = activeFilterCount(filters) > 0;

  const chipNodes = chips.map((c) => (
    <FilterChip
      key={c.kind}
      label={c.label}
      active={c.active}
      expanded={openFilter === c.kind}
      onPress={() => setOpenFilter(c.kind)}
      onLayout={(e) => {
        const r = e.nativeEvent.layout;
        setChipRects((prev) => ({ ...prev, [c.kind]: r }));
      }}
    />
  ));

  const panel = openFilter ? (
    <FilterPanel
      kind={openFilter}
      filters={filters}
      today={today}
      categories={categories}
      usage={usage}
      onApply={applyFilters}
      onClose={closeFilter}
    />
  ) : null;

  /* ---------- Danh sách ---------- */
  const loading = search.isPending;
  const showError = search.isError && search.data === undefined;
  const summary = searchSummaryText(flat.total, flat.totals);
  const isEmpty = !loading && !showError && groups.length === 0;

  const onEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const list = (
    <FlatList<SearchDayGroup>
      data={groups}
      keyExtractor={(g) => g.key}
      renderItem={({ item }) => (
        <SearchDayBlock
          group={item}
          query={queryText}
          selectedId={selected?.id}
          onOpen={openRow}
        />
      )}
      ListHeaderComponent={
        !wide && !isEmpty && !loading && !showError ? (
          <SummaryLine text={summary} />
        ) : undefined
      }
      ListEmptyComponent={
        loading ? (
          <SkeletonRows />
        ) : showError ? (
          <EmptyState
            tone="error"
            icon="cloud_off"
            title="Không tải được dữ liệu"
            description={userMessage(search.error)}
            actionLabel="Thử lại"
            actionIcon="refresh"
            onAction={() => {
              void search.refetch();
            }}
          />
        ) : (
          <NoResults filtered={anyFilter} onClear={clearFilters} />
        )
      }
      ListFooterComponent={
        isFetchingNextPage ? <SkeletonRows count={2} /> : undefined
      }
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={8}
      windowSize={7}
      style={scrollStyle}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: 4,
        ...(wide
          ? { paddingRight: Math.max(4, webGutter) }
          : { paddingHorizontal: 16 }),
        paddingBottom: scrollEndPadding({ gap: 32 }),
      }}
    />
  );

  /* ---------------- Desktop ---------------- */
  if (wide) {
    const chipRect = openFilter ? chipRects[openFilter] : undefined;
    return (
      <DesktopShell>
        <PageTransition
          variant="route-push"
          wide
          style={{ flex: 1, minHeight: 0 }}
        >
          <View
            onLayout={(e) => setMainWidth(e.nativeEvent.layout.width)}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              padding: 24,
              gap: 14,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <BackButton onPress={goBack} bordered />
              <UiText
                size={26}
                weight={700}
                accessibilityRole="header"
                style={{ marginHorizontal: 4 }}
              >
                Tìm kiếm
              </UiText>
              <SearchField
                value={text}
                onChangeText={setText}
                onClear={() => setText("")}
                showEscHint
              />
            </View>

            <View
              onLayout={(e) => {
                setRowTop(e.nativeEvent.layout.y);
                setRowLeft(e.nativeEvent.layout.x);
              }}
              accessibilityRole="toolbar"
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 8,
              }}
            >
              {chipNodes}
              {anyFilter ? <ClearFiltersChip onPress={clearFilters} /> : null}
              {!isEmpty && !loading && !showError ? (
                <View style={{ marginLeft: "auto" }}>
                  <SummaryLine text={summary} compact />
                </View>
              ) : null}
            </View>

            <View
              style={{ flex: 1, minHeight: 0, flexDirection: "row", gap: 20 }}
            >
              <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>{list}</View>
              <View style={{ width: SIDE_PANEL_WIDTH, minHeight: 0 }}>
                {selected ? (
                  <PageTransition
                    variant="panel"
                    transitionKey={selected.id}
                    wide
                    style={{ flex: 1, minHeight: 0 }}
                  >
                    <TransactionFormContainer
                      key={selected.id}
                      id={selected.id}
                      month={selected.month}
                      variant="panel"
                      onDone={() => setSelected(null)}
                    />
                  </PageTransition>
                ) : (
                  <View
                    style={{
                      padding: 20,
                      borderRadius: 24,
                      borderWidth: 1,
                      borderColor: palette.bd,
                      backgroundColor: palette.s1,
                    }}
                  >
                    <UiText size={14} color="tx3">
                      Bấm một giao dịch để sửa ở đây.
                    </UiText>
                  </View>
                )}
              </View>
            </View>

            {openFilter && chipRect ? (
              <FilterPopover
                title={FILTER_TITLES[openFilter]}
                top={rowTop + chipRect.y + chipRect.height + 8}
                left={Math.max(
                  0,
                  Math.min(
                    rowLeft + chipRect.x,
                    mainWidth - (openFilter === "type" ? 240 : 340),
                  ),
                )}
                width={openFilter === "type" ? 240 : 340}
                onClose={closeFilter}
              >
                {panel}
              </FilterPopover>
            ) : null}
          </View>
        </PageTransition>
      </DesktopShell>
    );
  }

  /* ---------------- Mobile ---------------- */
  return (
    <PageTransition
      variant="route-push"
      style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
    >
      <View
        style={{
          paddingTop: insets.top + 12,
          paddingBottom: 10,
          paddingHorizontal: 16,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <BackButton onPress={goBack} />
        <SearchField
          value={text}
          onChangeText={setText}
          onClear={() => setText("")}
        />
      </View>
      <View style={{ flexGrow: 0 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          accessibilityRole="toolbar"
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 2,
            paddingBottom: 10,
            gap: 8,
            alignItems: "center",
          }}
        >
          {chipNodes}
          {anyFilter ? <ClearFiltersChip onPress={clearFilters} /> : null}
        </ScrollView>
      </View>
      {list}
      {openFilter ? (
        <FilterSheet title={FILTER_TITLES[openFilter]} onClose={closeFilter}>
          {panel}
        </FilterSheet>
      ) : null}
    </PageTransition>
  );
}
