import type { Category } from "@jars/core";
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
} from "@jars/ui/components";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { useCategories, useJar } from "../../data/queries";
import { screenState } from "../../ui/screen-state";
import { jarDetailSubtitle } from "./closed-goals-section-logic";
import { JarAssignSheet } from "./jar-assign-sheet";
import { JarDetailContent } from "./jar-detail-content";
import { JarDetailSkeleton, useCloseGoalAction } from "./jar-detail-parts";
import { IconButton } from "./jar-parts";
import { resolveJarVisual } from "./jar-shared";
import { useJarLedgerOverlays } from "./use-jar-ledger-overlays";
import { useJarMap } from "./use-jar-map";
import { useSweepSurplusAction } from "./use-sweep-surplus-action";

function useCategoryMap() {
  const { data } = useCategories();
  return useMemo(() => new Map((data ?? []).map((c) => [c.id, c])), [data]);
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
  const { map: jarsMap, closedGoals, month } = useJarMap();
  const byId = useCategoryMap();
  const expenseCategories = useMemo(
    () => [...byId.values()].filter((c) => c.type === "expense"),
    [byId],
  );
  const closeGoal = useCloseGoalAction(onGone);
  const [assignCat, setAssignCat] = useState<Category | null>(null);

  const d = q.data;
  const sweep = useSweepSurplusAction({ jar: d, jarsMap, month });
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
  const meta = jarDetailSubtitle(d);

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
            {sweep.pill}
          </View>

          <JarDetailContent
            d={d}
            jarsMap={jarsMap}
            closedGoals={closedGoals}
            month={month}
            byId={byId}
            expenseCategories={expenseCategories}
            compactChart
            onSelectJar={onSelectJar}
            onSelectLedgerRow={ledgerOverlays.openRow}
            onPickCategory={setAssignCat}
            onCloseGoal={closeGoal.open}
            onDeleted={onGone}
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
      {sweep.sheet}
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
  const { map: jarsMap, closedGoals, month } = useJarMap();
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
  const sweep = useSweepSurplusAction({ jar: d, jarsMap, month });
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
                {jarDetailSubtitle(d)}
              </UiText>
            </View>
            {sweep.pill}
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
            closedGoals={closedGoals}
            month={month}
            byId={byId}
            expenseCategories={expenseCategories}
            onSelectJar={(gid) => router.push(`/hu/${gid}`)}
            onSelectLedgerRow={ledgerOverlays.openRow}
            onPickCategory={setAssignCat}
            onCloseGoal={closeGoal.open}
            onDeleted={close}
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
      {sweep.sheet}
    </PageTransition>
  );
}
