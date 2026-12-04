import { isGoalParentEligible, type JarDetail, type JarView } from "@jars/core";
import {
  CategoryIcon,
  Dialog,
  LineChart,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
  useToast,
} from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { userMessage } from "../../data/errors";
import { useUpdateJar } from "../../data/queries";
import { JarBillsReserveTiles } from "./jar-bills-reserve-tiles";
import {
  bpsToPercentText,
  heroJarAmountSize,
  resolveJarVisual,
  toDmy,
  vnd,
} from "./jar-shared";
import { buildGoalCardModel, formatSavingJarSubline } from "./jars-logic";

export { JarCategoriesCard, JarLedgerSection } from "./jar-detail-ledger";
export { JarDetailSkeleton } from "./jar-detail-skeleton";

export function JarSummaryCard({
  d,
  onTransfer,
  onAddGoal,
  onEdit,
  onCloseGoal,
}: {
  d: JarDetail;
  onTransfer: () => void;
  onAddGoal: () => void;
  onEdit: () => void;
  onCloseGoal: () => void;
}) {
  const { palette } = useJarsUi();
  const visual = resolveJarVisual(d, palette.acc);
  const canGoal = isGoalParentEligible(d);
  const ratio =
    d.monthIn > 0
      ? Math.min(100, (d.monthSpent / d.monthIn) * 100)
      : d.monthSpent > 0
        ? 100
        : 0;
  const pctNum =
    d.monthIn > 0 ? Math.round((d.monthSpent / d.monthIn) * 100) : 0;
  const carryIn =
    d.history.length >= 2 ? (d.history[d.history.length - 2]?.balance ?? 0) : 0;
  const balanceText = vnd(d.balance);
  const balanceSize = heroJarAmountSize(balanceText, 34);

  return (
    <View
      style={{
        padding: 16,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 12,
      }}
    >
      <View>
        <UiText size={13} weight={700} color="tx2">
          {d.kind === "saving" ? "Đang có" : "Còn trong hũ"}
        </UiText>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "baseline",
            gap: 4,
          }}
        >
          <UiText
            size={balanceSize}
            lineHeight={Math.round(balanceSize * 1.2)}
            weight={700}
          >
            {balanceText}
          </UiText>
          <UiText size={17} weight={700} color="tx3">
            ₫
          </UiText>
        </View>
      </View>
      {d.kind === "spend" ? <JarBillsReserveTiles bills={d.bills} /> : null}
      {d.kind === "goal" && d.progress ? (
        <View style={{ gap: 6 }}>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 6,
            }}
          >
            <UiText size={13} weight={700} color="tx2">
              {`Mục tiêu: ${vnd(d.progress.target)}`}
            </UiText>
            <UiText
              size={13}
              weight={700}
              color={d.status === "reached" ? "ok" : "tx"}
            >
              {`${Math.round(d.progress.pct)}%`}
            </UiText>
          </View>
          <View
            style={{
              height: 8,
              borderRadius: 999,
              backgroundColor: palette.s3,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                height: 8,
                width: `${Math.min(100, d.progress.pct)}%`,
                borderRadius: 999,
                backgroundColor:
                  d.status === "reached" ? palette.ok : visual.color,
              }}
            />
          </View>
          {d.feedMonthly != null ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
              <UiText
                size={12}
                weight={600}
                color="tx3"
              >{`${vnd(d.balance)} / ${vnd(d.progress.target)} · hạn ${d.deadline ? toDmy(d.deadline) : "—"}`}</UiText>
              <UiText
                size={12}
                weight={700}
                color={
                  (d.progress.monthReceived ?? 0) < d.feedMonthly
                    ? "warn"
                    : "tx2"
                }
              >{`Tháng này ${vnd(d.progress.monthReceived ?? 0)} / ${vnd(d.feedMonthly)}`}</UiText>
            </View>
          ) : (
            <UiText size={12} weight={600} color="tx3">
              {d.feedBps !== null
                ? `Nhận ${bpsToPercentText(d.feedBps)} mỗi lần hũ mẹ nạp · hạn ${d.deadline ? toDmy(d.deadline) : "—"}`
                : "Hũ mục tiêu độc lập"}
            </UiText>
          )}
        </View>
      ) : d.kind === "spend" ? (
        <View style={{ gap: 6 }}>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 6,
            }}
          >
            <UiText
              size={13}
              weight={700}
              color="tx2"
              style={{ flexShrink: 1 }}
            >
              {`Tháng này: chi ${vnd(d.monthSpent)} / nạp ${vnd(d.monthIn)}`}
            </UiText>
            <UiText size={13} weight={700} color="tx2">
              {`${pctNum}%`}
            </UiText>
          </View>
          <View
            style={{
              height: 8,
              borderRadius: 999,
              backgroundColor: palette.s3,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                height: 8,
                width: `${ratio}%`,
                borderRadius: 999,
                backgroundColor: d.balance < 0 ? palette.warn : visual.color,
              }}
            />
          </View>
          <UiText size={12} weight={600} color="tx3">
            {`Dư từ tháng trước: ${vnd(carryIn)} · cộng dồn sang tháng sau`}
          </UiText>
        </View>
      ) : (
        <UiText size={13} weight={700} color="tx2">
          {formatSavingJarSubline(d)}
        </UiText>
      )}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <ActionTile icon="swap_horiz" label="Chuyển" onPress={onTransfer} />
        {canGoal ? (
          <ActionTile icon="flag" label="Tách mục tiêu" onPress={onAddGoal} />
        ) : null}
        <ActionTile icon="edit" label="Sửa" onPress={onEdit} />
        {d.kind === "goal" ? (
          <ActionTile icon="archive" label="Đóng hũ" onPress={onCloseGoal} />
        ) : null}
      </View>
    </View>
  );
}

function ActionTile({
  icon,
  label,
  onPress,
}: {
  icon: string;
  label: string;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 72,
        minHeight: 56,
        borderRadius: 14,
        backgroundColor: pressed ? palette.s3 : palette.s2,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        paddingHorizontal: 6,
      })}
    >
      <UiIcon name={icon} size={20} color="acc" />
      <UiText size={12} weight={700} align="center">
        {label}
      </UiText>
    </Pressable>
  );
}

export function JarHistoryChart({
  d,
  compact = false,
}: {
  d: JarDetail;
  compact?: boolean;
}) {
  const { palette } = useJarsUi();
  const visual = resolveJarVisual(d, palette.acc);
  const items = compact ? d.history.slice(-6) : d.history;
  const [selectedIdx, setSelectedIdx] = useState(Math.max(0, items.length - 1));
  const safeIdx = Math.min(selectedIdx, Math.max(0, items.length - 1));
  const picked = items[safeIdx];

  return (
    <View
      style={{
        padding: 14,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 8,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 6,
        }}
      >
        <UiText size={15} weight={700}>
          Số dư theo thời gian
        </UiText>
        <UiText size={12} weight={700} color="tx3">
          {picked
            ? `T${Number(picked.month.slice(5, 7))}/${picked.month.slice(2, 4)}: ${vnd(picked.balance)}`
            : ""}
        </UiText>
      </View>

      <LineChart
        height={compact ? 120 : 150}
        selectedIndex={safeIdx}
        onSelect={setSelectedIdx}
        xLabels={items.map((h, i) =>
          i % (compact ? 1 : 2) === 0 || i === items.length - 1
            ? `T${Number(h.month.slice(5, 7))}`
            : null,
        )}
        columnLabels={items.map(
          (h) => `Tháng ${Number(h.month.slice(5, 7))}: ${vnd(h.balance)}`,
        )}
        series={[
          {
            values: items.map((h) => Math.max(0, h.balance)),
            color: visual.color,
            area: true,
          },
        ]}
      />
    </View>
  );
}

export function JarChildGoalsSection({
  goals,
  onOpenGoal,
}: {
  goals: readonly JarView[];
  onOpenGoal: (id: string) => void;
}) {
  const { palette } = useJarsUi();
  if (goals.length === 0) return null;

  return (
    <View style={{ gap: 8 }}>
      {goals.map((g) => {
        const m = buildGoalCardModel(g);
        const visual = resolveJarVisual(g, palette.acc);
        return (
          <Pressable
            key={g.id}
            accessibilityRole="button"
            onPress={() => onOpenGoal(g.id)}
            style={({ pressed }) => ({
              padding: 14,
              borderRadius: 20,
              backgroundColor: pressed ? palette.s2 : palette.s1,
              borderWidth: 1,
              borderColor: palette.bd,
              gap: 8,
            })}
          >
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 10,
              }}
            >
              <CategoryIcon icon={visual.icon} color={visual.color} size="sm" />
              <View style={{ flex: 1, minWidth: 110 }}>
                <UiText size={15} weight={700} numberOfLines={1}>
                  {g.name}
                </UiText>
                <UiText size={12} color="tx3" numberOfLines={1}>
                  {g.deadline
                    ? `Hạn ${formatGoalMonth(g.deadline)}`
                    : "Mục tiêu"}
                </UiText>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <UiText size={16} weight={700}>
                  {vnd(g.balance)}
                </UiText>
                {g.target ? (
                  <UiText size={11} weight={700} color="tx3">
                    {`/ ${vnd(g.target)}`}
                  </UiText>
                ) : null}
              </View>
            </View>
            <View
              style={{
                height: 6,
                borderRadius: 999,
                backgroundColor: palette.s3,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: 6,
                  width: `${m.pct}%`,
                  borderRadius: 999,
                  backgroundColor: m.reached ? palette.ok : visual.color,
                }}
              />
            </View>
            <UiText size={12} weight={700} color="tx2">
              {m.statusLine}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}

function formatGoalMonth(ymd: string): string {
  return `${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
}

export function useCloseGoalAction(onDone: () => void) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const updateJar = useUpdateJar();
  const { showToast } = useToast();

  const dialog = (jar: JarDetail | undefined) =>
    jar ? (
      <Dialog
        visible={confirmOpen}
        title={`Đóng mục tiêu “${jar.name}”?`}
        description="Số dư còn lại sẽ tự chuyển về hũ mẹ (hoặc Chưa chia nếu hũ mẹ đã xoá)."
        confirmLabel="Đóng mục tiêu"
        cancelLabel="Huỷ"
        loading={updateJar.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          updateJar.mutate(
            { id: jar.id, patch: { status: "closed" } },
            {
              onSuccess: () => {
                setConfirmOpen(false);
                showToast({
                  message: `Đã đóng mục tiêu “${jar.name}”`,
                  tone: "success",
                });
                onDone();
              },
              onError: (e) => {
                setConfirmOpen(false);
                showToast({ message: userMessage(e), tone: "error" });
              },
            },
          );
        }}
      />
    ) : null;

  return { open: () => setConfirmOpen(true), dialog };
}
