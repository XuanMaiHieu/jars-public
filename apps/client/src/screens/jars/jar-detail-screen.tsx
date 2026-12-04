import {
  type Category,
  type JarDetail,
  type JarView,
  monthOf,
  nowIso,
  type TransactionListItem,
} from "@jars/core";
import { breakpoints, spacing } from "@jars/ui";
import {
  CategoryIcon,
  EmptyState,
  PageTransition,
  ScrollColumn,
  SkeletonBox,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDataService } from "../../data/data-provider";
import { userMessage } from "../../data/errors";
import {
  useCategories,
  useIncomeRules,
  useJar,
  useJars,
  useSetTransactionJar,
} from "../../data/queries";
import { screenState } from "../../ui/screen-state";
import { JarOverrideSheet } from "../jar-impact/jar-impact-chip";
import { IncomeSplitSheet } from "./income-split-sheet";
import { JarAssignSheet } from "./jar-assign-sheet";
import { JarDetailContent } from "./jar-detail-content";
import { missingIncomeSourceMonths } from "./jar-detail-income-logic";
import { JarDetailSkeleton, useCloseGoalAction } from "./jar-detail-parts";
import type { LedgerDetailAction } from "./jar-ledger-detail-logic";
import { JarLedgerDetailSheet } from "./jar-ledger-detail-sheet";
import { IconButton } from "./jar-parts";
import { resolveJarVisual, toDmy } from "./jar-shared";
import type { JarLedgerRow } from "./jars-logic";
import type { PendingIncomeSplitRequest } from "./pending-split-store";
import { useJarAssignments } from "./use-jar-assignments";

function useJarMap() {
  const jarsQuery = useJars();
  const map = useMemo(() => {
    const out = new Map<string, JarView>();
    for (const j of jarsQuery.data?.jars ?? []) {
      out.set(j.id, j);
      for (const c of j.children) out.set(c.id, c);
    }
    return out;
  }, [jarsQuery.data?.jars]);
  return { map, month: jarsQuery.data?.month ?? monthOf(nowIso()) };
}

function useCategoryMap() {
  const { data } = useCategories();
  return useMemo(() => new Map((data ?? []).map((c) => [c.id, c])), [data]);
}

function useJarLedgerOverlays({
  jar,
  month,
  onNavigateJar,
}: {
  jar: JarDetail | undefined;
  month: string;
  onNavigateJar: (jarId: string) => void;
}) {
  const router = useRouter();
  const service = useDataService();
  const { showToast } = useToast();
  const jarsMapInfo = useJarMap();
  const rulesQuery = useIncomeRules();
  const setTxJar = useSetTransactionJar();
  const jarAssign = useJarAssignments(month);

  const [selectedRow, setSelectedRow] = useState<JarLedgerRow | null>(null);
  const [resplitReq, setResplitReq] =
    useState<PendingIncomeSplitRequest | null>(null);
  const [overrideTx, setOverrideTx] = useState<{
    txId: string;
    categoryId: string;
    categoryName: string;
  } | null>(null);

  const hasAllocate = Boolean(
    jar?.entries.some((e) => e.kind === "allocate" && e.sourceTxId !== null),
  );
  const monthTxQuery = useQuery({
    queryKey: ["jar-detail-income-txs", month],
    queryFn: () => service.listTransactions({ month }),
    enabled: hasAllocate,
  });

  const sourceMonths = useMemo(
    () =>
      missingIncomeSourceMonths(
        jar?.entries ?? [],
        month,
        monthTxQuery.data ?? [],
      ),
    [jar?.entries, month, monthTxQuery.data],
  );
  const sourceMonthQueries = useQueries({
    queries: sourceMonths.map((sourceMonth) => ({
      queryKey: ["jar-detail-income-txs", sourceMonth],
      queryFn: () => service.listTransactions({ month: sourceMonth }),
      enabled: hasAllocate,
    })),
  });

  const incomeTransactionsById = useMemo(() => {
    const out = new Map<string, TransactionListItem>();
    const transactions = [
      ...(monthTxQuery.data ?? []),
      ...sourceMonthQueries.flatMap((query) => query.data ?? []),
    ];
    for (const tx of transactions) {
      if (tx.category.type === "income") {
        out.set(tx.id, tx);
      }
    }
    return out;
  }, [monthTxQuery.data, sourceMonthQueries]);

  const handleAction = (action: LedgerDetailAction) => {
    setSelectedRow(null);
    if (action.kind === "close") return;
    if (action.kind === "open-jar") {
      onNavigateJar(action.jarId);
      return;
    }
    if (action.kind === "reverse-transfer") {
      router.push({
        pathname: "/hu/form",
        params: {
          screen: "chuyen",
          from: action.fromJarId,
          to: action.toJarId,
          amount: String(action.amount),
          note: action.note,
        },
      });
      return;
    }
    if (action.kind === "open-tx") {
      router.push(`/giao-dich/${action.txId}`);
      return;
    }
    if (action.kind === "resplit-income") {
      setResplitReq({
        txId: action.txId,
        categoryName: action.categoryName,
        amount: action.amount,
        isResplit: true,
      });
      return;
    }
    if (action.kind === "change-expense-jar") {
      setOverrideTx({
        txId: action.txId,
        categoryId: action.categoryId,
        categoryName: action.categoryName,
      });
    }
  };

  const defaultOverrideJarId = overrideTx
    ? (jarAssign.categoryJarMap.get(overrideTx.categoryId) ?? null)
    : null;
  const selectedOverrideJarId = overrideTx
    ? (jarAssign.txOverrideMap.get(overrideTx.txId) ?? defaultOverrideJarId)
    : null;

  const nodes = (
    <>
      {jar ? (
        <JarLedgerDetailSheet
          visible={selectedRow !== null}
          row={selectedRow}
          jar={jar}
          allJarsById={jarsMapInfo.map}
          incomeTransactionsById={incomeTransactionsById}
          incomeRules={rulesQuery.data ?? []}
          onAction={handleAction}
          onClose={() => setSelectedRow(null)}
        />
      ) : null}
      {resplitReq ? (
        <IncomeSplitSheet
          key={`resplit:${resplitReq.txId}`}
          request={resplitReq}
          onClose={() => setResplitReq(null)}
        />
      ) : null}
      {overrideTx ? (
        <JarOverrideSheet
          visible
          categoryName={overrideTx.categoryName}
          jars={jarAssign.selectableExpenseJars}
          selectedJarId={selectedOverrideJarId}
          defaultJarId={defaultOverrideJarId}
          onSelect={(targetJarId) => {
            setTxJar.mutate(
              { transactionId: overrideTx.txId, jarId: targetJarId },
              {
                onSuccess: () => {
                  const destName =
                    jarAssign.selectableExpenseJars.find(
                      (j) => j.id === (targetJarId ?? defaultOverrideJarId),
                    )?.name ?? "hũ mặc định";
                  showToast({
                    message:
                      targetJarId === null
                        ? `Đã đưa về ${destName}`
                        : `Đã chuyển khoản chi sang ${destName}`,
                    tone: "success",
                  });
                },
                onError: (e) =>
                  showToast({ message: userMessage(e), tone: "error" }),
              },
            );
          }}
          onClose={() => setOverrideTx(null)}
        />
      ) : null}
    </>
  );

  return { openRow: setSelectedRow, nodes };
}

/** Panel chi tiết hũ bên phải (desktop `V2DesktopHu`). */
export function JarDetailPanel({
  id,
  onSelectJar,
  onGone,
}: {
  id: string;
  onSelectJar: (jarId: string) => void;
  onGone: () => void;
}) {
  const { palette } = useJarsUi();
  const q = useJar(id);
  const { map: jarsMap, month } = useJarMap();
  const byId = useCategoryMap();
  const expenseCategories = useMemo(
    () => [...byId.values()].filter((c) => c.type === "expense"),
    [byId],
  );
  const closeGoal = useCloseGoalAction(onGone);
  const [assignCat, setAssignCat] = useState<Category | null>(null);

  const d = q.data;
  const ledgerOverlays = useJarLedgerOverlays({
    jar: d,
    month,
    onNavigateJar: onSelectJar,
  });
  const spendJars = useMemo(
    () => [...jarsMap.values()].filter((j) => j.kind === "spend"),
    [jarsMap],
  );

  const state = screenState({
    isPending: q.isPending,
    isError: q.isError,
    isFetching: q.isFetching,
    data: d,
  });

  const shell = (children: React.ReactNode) => (
    <View
      accessibilityLabel={d ? `Chi tiết ${d.name}` : "Chi tiết hũ"}
      style={{
        padding: 18,
        borderRadius: 20,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 14,
      }}
    >
      {children}
    </View>
  );

  if (state === "error") {
    return shell(
      <EmptyState
        tone="error"
        icon="cloud_off"
        title="Không tải được chi tiết hũ"
        description={userMessage(q.error)}
        actionLabel="Thử lại"
        actionIcon="refresh"
        onAction={() => void q.refetch()}
      />,
    );
  }
  if (!d) {
    return shell(<JarDetailSkeleton />);
  }

  const visual = resolveJarVisual(d, palette.acc);
  const meta =
    d.kind === "saving"
      ? "Tích luỹ · nhận mọi phần còn lại"
      : d.kind === "goal"
        ? `Mục tiêu · bắt đầu ${toDmy(d.startDate)}`
        : `${d.categoryIds.length} danh mục · bắt đầu ${toDmy(d.startDate)}`;

  return (
    <>
      {shell(
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <CategoryIcon icon={visual.icon} color={visual.color} size="lg" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
              >
                <UiText
                  size={19}
                  weight={700}
                  numberOfLines={1}
                  accessibilityRole="header"
                >
                  {d.name}
                </UiText>
                {d.renewMonths != null ? (
                  <UiIcon name="autorenew" size={18} color="tx3" />
                ) : null}
              </View>
              <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
                {meta}
              </UiText>
            </View>
          </View>

          <JarDetailContent
            d={d}
            jarsMap={jarsMap}
            byId={byId}
            expenseCategories={expenseCategories}
            compactChart
            onSelectJar={onSelectJar}
            onSelectLedgerRow={ledgerOverlays.openRow}
            onPickCategory={setAssignCat}
            onCloseGoal={closeGoal.open}
          />
        </>,
      )}
      {closeGoal.dialog(d)}
      <JarAssignSheet
        visible={assignCat !== null}
        category={assignCat}
        currentJarId={d.id}
        spendJars={spendJars}
        onClose={() => setAssignCat(null)}
      />
      {ledgerOverlays.nodes}
    </>
  );
}

/** Màn chi tiết một hũ (mobile `V2HuChiTiet`). Desktop redirect về `/hu?sel=<id>`. */
export function JarDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;

  const q = useJar(id);
  const { map: jarsMap, month } = useJarMap();
  const byId = useCategoryMap();
  const expenseCategories = useMemo(
    () => [...byId.values()].filter((c) => c.type === "expense"),
    [byId],
  );
  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/hu");
  const closeGoal = useCloseGoalAction(close);
  const [assignCat, setAssignCat] = useState<Category | null>(null);
  const d = q.data;
  const ledgerOverlays = useJarLedgerOverlays({
    jar: d,
    month,
    onNavigateJar: (gid) => router.push(`/hu/${gid}`),
  });

  if (wide) {
    return <Redirect href={{ pathname: "/hu", params: { sel: id } }} />;
  }

  const spendJars = [...jarsMap.values()].filter((j) => j.kind === "spend");
  const state = screenState({
    isPending: q.isPending,
    isError: q.isError,
    isFetching: q.isFetching,
    data: d,
  });
  const padX = Math.max(insets.left, spacing[4]);
  const visual = d ? resolveJarVisual(d, palette.acc) : null;

  return (
    <PageTransition
      variant="route-push"
      style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={{
          paddingTop: insets.top + spacing[3],
          paddingHorizontal: padX,
          paddingBottom: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <IconButton icon="arrow_back" label="Quay lại Hũ" onPress={close} />
        {d && visual ? (
          <>
            <CategoryIcon icon={visual.icon} color={visual.color} size="sm" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <UiText
                size={19}
                weight={700}
                numberOfLines={1}
                accessibilityRole="header"
              >
                {d.name}
              </UiText>
              <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
                {d.kind === "saving"
                  ? `Tích luỹ · bắt đầu ${toDmy(d.startDate)}`
                  : d.kind === "goal"
                    ? `Mục tiêu · bắt đầu ${toDmy(d.startDate)}`
                    : `${d.categoryIds.length} danh mục · bắt đầu ${toDmy(d.startDate)}`}
              </UiText>
            </View>
          </>
        ) : (
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <SkeletonBox width={38} height={38} borderRadius={12} tone="s2" />
            <SkeletonBox width="50%" height={18} borderRadius={6} tone="s3" />
          </View>
        )}
      </View>

      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: padX,
          paddingTop: 8,
          gap: 14,
        }}
      >
        {state === "error" ? (
          <EmptyState
            tone="error"
            icon="cloud_off"
            title="Không tải được chi tiết hũ"
            description={userMessage(q.error)}
            actionLabel="Thử lại"
            actionIcon="refresh"
            onAction={() => void q.refetch()}
          />
        ) : d ? (
          <JarDetailContent
            d={d}
            jarsMap={jarsMap}
            byId={byId}
            expenseCategories={expenseCategories}
            onSelectJar={(gid) => router.push(`/hu/${gid}`)}
            onSelectLedgerRow={ledgerOverlays.openRow}
            onPickCategory={setAssignCat}
            onCloseGoal={closeGoal.open}
          />
        ) : (
          <JarDetailSkeleton showChart />
        )}
      </ScrollColumn>
      {closeGoal.dialog(d)}
      {d ? (
        <JarAssignSheet
          visible={assignCat !== null}
          category={assignCat}
          currentJarId={d.id}
          spendJars={spendJars}
          onClose={() => setAssignCat(null)}
        />
      ) : null}
      {ledgerOverlays.nodes}
    </PageTransition>
  );
}
