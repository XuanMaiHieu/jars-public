import type { Category } from "@jars/core";
import {
  Button,
  EmptyState,
  fontSize,
  PageTransition,
  Pressable,
  ScrollColumn,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import {
  useCategories,
  useJar,
  useJars,
  useLoans,
  useUnallocatedIncome,
} from "../../data/queries";
import { screenState } from "../../ui/screen-state";
import { bellLabel } from "../alerts/alerts-logic";
import { useAlerts } from "../alerts/use-alerts";
import { LoanDetailPanel } from "../loans/loan-detail";
import { LoansList } from "../loans/loans-list";
import { groupLoans } from "../loans/loans-logic";
import { IncomeSplitHost } from "./income-split-sheet";
import { JarAssignSheet } from "./jar-assign-sheet";
import { JarDetailPanel } from "./jar-detail-screen";
import {
  jarCardContainerStyle,
  jarGridFillerCount,
  jarGridRowStyle,
} from "./jar-grid-logic";
import {
  BellButton,
  GrowthHeroCard,
  IconButton,
  JarModeSwitch,
  type JarsMode,
  JarsSkeleton,
  SectionTitle,
  SpendJarCard,
  UnallocatedCard,
  UncategorizedSpendCard,
} from "./jar-parts";
import { JarSetupView } from "./jar-setup";
import { vnd } from "./jar-shared";
import { buildSpendJarCardModel, partitionOverviewJars } from "./jars-logic";
import { requestIncomeSplit } from "./pending-split-store";
import { SavingGoalSubList } from "./saving-goal-sublist";
import { useGoalCardActions } from "./use-goal-card-actions";
import { useJarsLayout } from "./use-jars-layout";

/** Tab Hũ (`V2Hu` + `V2DesktopHu`), thay thế tab Ngân sách. */
export function JarsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    tab?: string;
    sel?: string;
    loan?: string;
    splitTx?: string;
  }>();
  const { width, desktop, panelWidth } = useJarsLayout();
  const insets = useSafeAreaInsets();
  const { palette } = useJarsUi();

  const [mode, setMode] = useState<JarsMode>(
    params.tab === "muon-no" ? "loans" : "jars",
  );
  const [pickedJar, setPickedJar] = useState<string | null>(params.sel ?? null);
  const [pickedLoan, setPickedLoan] = useState<string | null>(
    params.loan ?? null,
  );
  const [assignCat, setAssignCat] = useState<Category | null>(null);
  const goalActions = useGoalCardActions();

  useEffect(() => {
    if (params.loan) {
      setMode("loans");
      setPickedLoan(params.loan);
    } else if (params.sel) {
      setMode("jars");
      setPickedJar(params.sel);
    } else if (params.tab === "muon-no") {
      setMode("loans");
    } else if (params.tab === "hu") {
      setMode("jars");
    }
  }, [params.tab, params.sel, params.loan]);

  useEffect(() => {
    if (params.splitTx) {
      requestIncomeSplit({ txId: params.splitTx });
    }
  }, [params.splitTx]);

  const jarsQuery = useJars();
  const unallocQuery = useUnallocatedIncome();
  const catsQuery = useCategories();
  const loansQuery = useLoans();
  const alerts = useAlerts();

  const overview = jarsQuery.data;
  const topJars = overview?.jars ?? [];
  const partitioned = useMemo(() => partitionOverviewJars(topJars), [topJars]);
  const savingDetail = useJar(partitioned.savingJar?.id ?? "", undefined, {
    enabled: Boolean(partitioned.savingJar?.id),
  });

  const catMap = useMemo(
    () => new Map((catsQuery.data ?? []).map((c) => [c.id, c])),
    [catsQuery.data],
  );
  const spendCardModels = useMemo(
    () => partitioned.spendJars.map((j) => buildSpendJarCardModel(j, topJars)),
    [partitioned.spendJars, topJars],
  );

  const loanCount = (loansQuery.data ?? []).filter(
    (l) => l.status !== "settled",
  ).length;
  const loanGroups = useMemo(
    () => groupLoans(loansQuery.data ?? []),
    [loansQuery.data],
  );

  const allSelectableIds = useMemo(
    () => topJars.flatMap((j) => [j.id, ...j.children.map((c) => c.id)]),
    [topJars],
  );
  const selectedJarId = desktop
    ? (allSelectableIds.find((id) => id === pickedJar) ??
      partitioned.spendJars[0]?.id ??
      partitioned.savingJar?.id ??
      topJars[0]?.id ??
      null)
    : null;
  const selectedLoanId = desktop
    ? ((loansQuery.data ?? []).find((l) => l.id === pickedLoan)?.id ??
      loanGroups.open[0]?.id ??
      loanGroups.done[0]?.id ??
      null)
    : null;

  const state = screenState({
    isPending: jarsQuery.isPending,
    isError: jarsQuery.isError,
    isFetching: jarsQuery.isFetching,
    data: overview,
  });

  const openJar = (id: string) => {
    if (desktop) setPickedJar(id);
    else router.push(`/hu/${id}`);
  };
  const openLoan = (id: string) => {
    if (desktop) setPickedLoan(id);
    else router.push(`/hu/muon-no/${id}`);
  };
  const openRules = () =>
    router.push({
      pathname: "/hu/form",
      params: { screen: "cong-thuc" },
    });
  const openTransfer = (from?: string, to?: string, amount?: number) =>
    router.push({
      pathname: "/hu/form",
      params: {
        screen: "chuyen",
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(amount !== undefined ? { amount: String(amount) } : {}),
      },
    });
  const openCreateJar = () =>
    router.push({ pathname: "/hu/form", params: { screen: "sua" } });
  const openLoanForm = () => router.push("/hu/muon-no/them");
  const openAlerts = () => router.push("/hu/canh-bao");

  const monthNum = overview ? Number(overview.month.slice(5, 7)) : 1;
  const uncat = overview?.uncategorizedSpend;
  const uncatDetail = useMemo(() => {
    if (!uncat || uncat.categories.length === 0) return "";
    const first = uncat.categories[0];
    if (!first) return "";
    const name = catMap.get(first.categoryId)?.name ?? "Danh mục";
    return `${name} ${vnd(uncat.amount)}`;
  }, [uncat, catMap]);

  const jarsBody =
    state === "error" ? (
      <View style={{ paddingVertical: 24 }}>
        <EmptyState
          tone="error"
          icon="cloud_off"
          title="Không tải được Hũ"
          description={userMessage(jarsQuery.error)}
          actionLabel="Thử lại"
          actionIcon="refresh"
          onAction={() => void jarsQuery.refetch()}
        />
      </View>
    ) : state === "loading" ? (
      <JarsSkeleton desktop={desktop} />
    ) : topJars.length === 0 ? (
      <JarSetupView
        balance={overview?.balance ?? null}
        onCustomJar={openCreateJar}
      />
    ) : (
      <View style={{ gap: desktop ? 14 : 10 }}>
        <View style={{ gap: desktop ? 12 : 10 }}>
          <UnallocatedCard
            unallocated={overview?.unallocated ?? null}
            pending={unallocQuery.data ?? []}
            onSplitPending={(u) =>
              requestIncomeSplit({
                txId: u.transaction.id,
                categoryName: u.transaction.category.name,
                amount: u.transaction.amount,
              })
            }
          />
          {partitioned.savingJar ? (
            <View style={{ gap: 8 }}>
              <GrowthHeroCard
                jar={partitioned.savingJar}
                selected={desktop && selectedJarId === partitioned.savingJar.id}
                sparkValues={savingDetail.data?.history.map((h) => h.balance)}
                onPress={() => openJar(partitioned.savingJar?.id ?? "")}
              />
              <SavingGoalSubList
                savingJar={partitioned.savingJar}
                onPressGoal={openJar}
                onAction={goalActions.handleCardAction}
              />
            </View>
          ) : null}
        </View>

        <SectionTitle
          label={`Hũ chi tiêu · ${spendCardModels.length}`}
          right={
            <UiText size={12} weight={700} color="tx3">
              {`đã chi / đã nạp tháng ${monthNum}`}
            </UiText>
          }
        />

        <View style={jarGridRowStyle(width)}>
          {spendCardModels.map((model) => (
            <View key={model.jar.id} style={jarCardContainerStyle(width)}>
              <SpendJarCard
                model={model}
                desktop={desktop}
                selected={desktop && selectedJarId === model.jar.id}
                onPress={() => openJar(model.jar.id)}
                onPressGoal={openJar}
                onGoalAction={goalActions.handleCardAction}
                onPressCover={(from, to, amt) => openTransfer(from, to, amt)}
              />
            </View>
          ))}
          {jarGridFillerCount(spendCardModels.length, width) === 1 ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={jarCardContainerStyle(width)}
            />
          ) : null}
        </View>

        {uncat && uncat.count > 0 ? (
          <UncategorizedSpendCard
            amount={uncat.amount}
            count={uncat.count}
            detail={uncatDetail}
            onPress={() => {
              const firstCid = uncat.categories[0]?.categoryId;
              const cat = firstCid ? (catMap.get(firstCid) ?? null) : null;
              if (cat) setAssignCat(cat);
              else router.push("/danh-muc");
            }}
          />
        ) : null}

        {overview?.balance !== null && overview?.balance !== undefined ? (
          <UiText size={10} color="tx3" style={{ paddingHorizontal: 4 }}>
            {`Các hũ + Chưa chia = Số dư ${vnd(overview.balance)}. Dư cuối tháng tự giữ lại trong hũ.`}
          </UiText>
        ) : null}
      </View>
    );

  const body =
    mode === "loans" ? (
      <LoansList
        selectedId={selectedLoanId}
        onOpen={openLoan}
        onAdd={openLoanForm}
      />
    ) : (
      jarsBody
    );

  const bell = (
    <BellButton
      count={alerts.count}
      label={bellLabel(alerts.count)}
      onPress={openAlerts}
    />
  );

  const overlays = (
    <>
      <JarAssignSheet
        visible={assignCat !== null}
        category={assignCat}
        currentJarId={null}
        spendJars={partitioned.spendJars}
        onClose={() => setAssignCat(null)}
      />
      <IncomeSplitHost />
      {goalActions.dialog}
    </>
  );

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
            minHeight: 44,
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            paddingHorizontal: 24,
            paddingBottom: 16,
          }}
        >
          <View>
            <UiText
              size={fontSize.titleDesktop}
              lineHeight={34}
              weight={700}
              accessibilityRole="header"
            >
              Hũ
            </UiText>
            {overview?.balance !== null && overview?.balance !== undefined ? (
              <UiText size={13} weight={600} color="tx3">
                {`Các hũ + Chưa chia = Số dư ${vnd(overview.balance)}`}
              </UiText>
            ) : null}
          </View>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
            }}
          >
            {bell}
            {mode === "jars" ? (
              <>
                <Button
                  label="Công thức chia"
                  variant="secondary"
                  iconName="tune"
                  onPress={openRules}
                />
                {topJars.length >= 2 ? (
                  <Button
                    label="Chuyển"
                    variant="secondary"
                    iconName="swap_horiz"
                    onPress={() => openTransfer()}
                  />
                ) : null}
                <Button
                  label="Thêm hũ"
                  iconName="add"
                  onPress={openCreateJar}
                />
              </>
            ) : (
              <Button
                label="Thêm khoản mượn"
                iconName="add"
                onPress={openLoanForm}
              />
            )}
          </View>
        </View>

        <View style={{ paddingHorizontal: 24, paddingBottom: 16, width: 360 }}>
          <JarModeSwitch
            value={mode}
            onChange={setMode}
            loanCount={loanCount}
          />
        </View>

        <View
          style={{
            flex: 1,
            minHeight: 0,
            flexDirection: "row",
            gap: 20,
            paddingHorizontal: 24,
          }}
        >
          <ScrollColumn
            style={{ flex: 1, minWidth: 0 }}
            contentContainerStyle={{ gap: 12 }}
          >
            <PageTransition
              variant="content"
              transitionKey={`${mode}:${state === "loading" ? "loading" : "ready"}`}
            >
              {body}
            </PageTransition>
          </ScrollColumn>
          {mode === "jars" && selectedJarId && topJars.length > 0 ? (
            <ScrollColumn
              style={{ width: panelWidth, flexGrow: 0, minHeight: 0 }}
            >
              <PageTransition
                variant="panel"
                transitionKey={selectedJarId}
                wide
              >
                <JarDetailPanel
                  key={selectedJarId}
                  id={selectedJarId}
                  onSelectJar={setPickedJar}
                  onGone={() => setPickedJar(null)}
                />
              </PageTransition>
            </ScrollColumn>
          ) : null}
          {mode === "loans" && selectedLoanId ? (
            <ScrollColumn
              style={{ width: panelWidth, flexGrow: 0, minHeight: 0 }}
            >
              <PageTransition
                variant="panel"
                transitionKey={selectedLoanId}
                wide
              >
                <LoanDetailPanel
                  key={selectedLoanId}
                  id={selectedLoanId}
                  onGone={() => setPickedLoan(null)}
                />
              </PageTransition>
            </ScrollColumn>
          ) : null}
        </View>

        {overlays}
      </View>
    );
  }

  const headerStyle = {
    paddingTop: insets.top + 12,
    paddingHorizontal: 16,
    paddingBottom: 4,
    gap: 10,
  };
  const rowBetween = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    gap: 8,
  };
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View style={headerStyle}>
        <View style={rowBetween}>
          <UiText size={fontSize.title} weight={700} accessibilityRole="header">
            Hũ
          </UiText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {mode === "jars" ? (
              <>
                <IconButton
                  icon="tune"
                  label="Công thức chia thu nhập"
                  onPress={openRules}
                />
                {topJars.length >= 2 ? (
                  <IconButton
                    icon="swap_horiz"
                    label="Chuyển giữa các hũ"
                    onPress={() => openTransfer()}
                  />
                ) : null}
                {bell}
              </>
            ) : (
              <>
                {bell}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Thêm khoản mượn"
                  onPress={openLoanForm}
                  style={{
                    height: 44,
                    paddingHorizontal: 14,
                    borderRadius: 14,
                    backgroundColor: palette.acc,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  <UiIcon name="add" size={20} color="accTx" />
                  <UiText size={15} weight={700} color="accTx">
                    Thêm
                  </UiText>
                </Pressable>
              </>
            )}
          </View>
        </View>
        <JarModeSwitch value={mode} onChange={setMode} loanCount={loanCount} />
      </View>

      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          gap: 10,
        }}
      >
        <PageTransition
          variant="content"
          transitionKey={`${mode}:${state === "loading" ? "loading" : "ready"}`}
        >
          {body}
        </PageTransition>
      </ScrollColumn>

      {overlays}
    </View>
  );
}
