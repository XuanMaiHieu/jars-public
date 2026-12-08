import { cycleDeadline, type JarView } from "@jars/core";
import { goalSpendChip } from "../jars/jar-goal-cycle-logic";
import { shortVnd, vnd } from "../jars/jar-shared";

export interface OriginalTxJarRef {
  id: string;
  amount: number;
  categoryId: string;
  categoryType: "income" | "expense";
  occurredAt: string;
}

export interface ComputeJarImpactParams {
  jars: readonly JarView[];
  categoryJarMap: ReadonlyMap<string, string>;
  txOverrideMap: ReadonlyMap<string, string>;
  selectedOverrideJarId: string | null | undefined;
  occurredAt: string;
  categoryId: string | null;
  categoryType: "income" | "expense";
  amount: number;
  original?: OriginalTxJarRef | undefined;
  excludeMonthlyLimit?: boolean | undefined;
}

export interface JarImpactModel {
  jarId: string;
  defaultJarId: string | null;
  jarName: string;
  jarIcon: string | null;
  jarColor: string | null;
  before: number;
  after: number;
  isNegativeAfter: boolean;
  isOverride: boolean;
  isClosed?: boolean;
  hasAfter: boolean;
  chipNowText: string;
  afterText: string;
  goalChipText: string | null;
  limitLine?: string | null;
  isOverLimitAfter?: boolean;
  showNegNote: boolean;
  ariaLabel: string;
}

export const JAR_OVERRIDE_LABELS = {
  defaultCategory: "mặc định theo danh mục",
} as const;

export function jarOverrideGoalStatus(
  kind: JarView["kind"],
  status: string | undefined,
): string | null {
  if (kind !== "goal") return null;
  if (status === "spent-done") return "đã chi đủ";
  if (status === "enough-for-cycle") return "đủ cho kỳ này";
  return null;
}

function resolveGoalChipText(jar: JarView): string | null {
  if (jar.kind !== "goal") return null;
  const target = jar.target ?? 0;
  const cycles = jar.progress?.cycles;
  if (cycles) {
    const unpaid = cycles.cycles.find(
      (c) =>
        !c.skipped && c.index <= cycles.currentIndex && c.spentCapped < target,
    );
    if (unpaid) {
      return goalSpendChip({
        name: jar.name,
        deadline: unpaid.deadline,
        prepaid: false,
      });
    }
    if (jar.renewMonths != null && jar.deadline !== null) {
      const nextIdx = cycles.currentIndex + 1;
      const nextDeadline = cycleDeadline(
        jar.deadline,
        jar.renewMonths,
        nextIdx,
      );
      return goalSpendChip({
        name: jar.name,
        deadline: nextDeadline,
        prepaid: true,
      });
    }
  }
  if (jar.deadline) {
    return goalSpendChip({
      name: jar.name,
      deadline: jar.deadline,
      prepaid: false,
    });
  }
  return null;
}

export function vnDayOf(occurredAt: string): string {
  return occurredAt.slice(0, 10);
}

/** Tính tác động của giao dịch Chi lên hũ hiệu lực (`V2FormHu.dc.html`). */
export function computeJarImpact(
  params: ComputeJarImpactParams,
): JarImpactModel | null {
  if (params.categoryType !== "expense") return null;
  if (!params.categoryId && !params.selectedOverrideJarId) return null;

  const jarById = new Map(params.jars.map((j) => [j.id, j]));
  const defaultJarId = params.categoryId
    ? (params.categoryJarMap.get(params.categoryId) ?? null)
    : null;
  const savedOverrideId = params.original
    ? (params.txOverrideMap.get(params.original.id) ?? null)
    : null;

  const overrideJarId =
    params.selectedOverrideJarId !== undefined
      ? params.selectedOverrideJarId
      : savedOverrideId;

  const effectiveJarId = overrideJarId ?? defaultJarId;
  if (!effectiveJarId) return null;

  const jar = jarById.get(effectiveJarId);
  if (!jar || jar.kind === "saving") return null;

  const before = jarImpactBefore(jar, params, savedOverrideId);

  const txDay = vnDayOf(params.occurredAt);
  const deducts = txDay >= jar.startDate ? params.amount : 0;
  const after = before - deducts;
  const isNegativeAfter = after < 0;
  const isClosed = jar.status === "closed";
  const hasAfter = params.amount > 0;
  const isOverride = overrideJarId !== null && overrideJarId !== defaultJarId;

  const chipNowText = `còn ${vnd(before)}`;
  const afterText = `còn ${vnd(after)}`;
  const goalChipText = isClosed ? null : resolveGoalChipText(jar);
  const limitInfo = resolveMonthlyLimitImpact(jar, params, deducts);

  return {
    jarId: jar.id,
    defaultJarId,
    jarName: jar.name,
    jarIcon: jar.icon,
    jarColor: jar.color,
    before,
    after,
    isNegativeAfter,
    isOverride,
    isClosed,
    hasAfter,
    chipNowText,
    afterText,
    goalChipText,
    limitLine: limitInfo.limitLine,
    isOverLimitAfter: limitInfo.isOverLimitAfter,
    showNegNote: !isClosed && isNegativeAfter && hasAfter,
    ariaLabel: isClosed
      ? `Mục tiêu ${jar.name} (đã đóng). Bấm để chuyển sang hũ khác`
      : `${goalChipText ?? `Hũ ${jar.name}`} ${chipNowText} đồng${hasAfter ? `, sau giao dịch này ${afterText}` : ""}. Bấm để tính vào hũ khác`,
  };
}

function resolveMonthlyLimitImpact(
  jar: JarView,
  params: ComputeJarImpactParams,
  deducts: number,
): { limitLine: string | null; isOverLimitAfter: boolean } {
  const lim = jar.monthlyLimitStatus;
  if (
    jar.kind !== "spend" ||
    !lim ||
    params.excludeMonthlyLimit ||
    params.occurredAt.slice(0, 7) !== lim.month
  ) {
    return { limitLine: null, isOverLimitAfter: false };
  }
  const limitBefore = lim.remaining;
  const limitAfter = limitBefore - deducts;
  const monthNum = Number(lim.month.slice(5));
  const beforeStr =
    limitBefore >= 0
      ? `còn ${shortVnd(limitBefore)}`
      : `vượt ${shortVnd(Math.abs(limitBefore))}`;
  if (deducts <= 0) {
    return {
      limitLine: `Giới hạn tháng ${monthNum} ${beforeStr}`,
      isOverLimitAfter: limitBefore < 0,
    };
  }
  const afterStr =
    limitAfter >= 0
      ? `còn ${shortVnd(limitAfter)}`
      : `vượt ${shortVnd(Math.abs(limitAfter))}`;
  return {
    limitLine: `Giới hạn tháng ${monthNum} ${beforeStr} → ${afterStr}`,
    isOverLimitAfter: limitAfter < 0,
  };
}

function jarImpactBefore(
  jar: JarView,
  params: ComputeJarImpactParams,
  savedOverrideId: string | null,
): number {
  let before = jar.balance;
  if (params.original && params.original.categoryType === "expense") {
    const origDefault =
      params.categoryJarMap.get(params.original.categoryId) ?? null;
    const origEffective = savedOverrideId ?? origDefault;
    if (
      origEffective === jar.id &&
      vnDayOf(params.original.occurredAt) >= jar.startDate
    ) {
      before += params.original.amount;
    }
  }
  return before;
}
