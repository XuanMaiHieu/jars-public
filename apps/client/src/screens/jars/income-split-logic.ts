import {
  type AllocationPreview,
  allocateIncome,
  type IncomeRule,
  type IncomeRuleLine,
  type JarAmountLine,
  type JarView,
} from "@jars/core";
import {
  visibleOpenAllocationLines,
  visibleSplitRows,
} from "./jar-allocation-visible-logic";
import { bpsToPercentText, vnd } from "./jar-shared";

export const SENTINEL_REMAINDER_ID = "__deleted_remainder__";

export interface AllocationNotices {
  hasSkippedJars: boolean;
  skippedNote: string | null;
  sentinelShortfall: number;
  unallocatedRemainderNote: string | null;
  fixedShortfalls: { jarId: string; missing: number }[];
  totalFixedMissing: number;
}

export function inspectAllocationPreview(
  preview: AllocationPreview,
  openJarsById: ReadonlyMap<string, JarView>,
): AllocationNotices {
  const hasSkippedJars = (preview.skippedJarIds?.length ?? 0) > 0;
  let sentinelShortfall = 0;
  const fixedShortfalls: { jarId: string; missing: number }[] = [];

  for (const s of preview.shortfalls) {
    if (s.jarId === SENTINEL_REMAINDER_ID || !openJarsById.has(s.jarId)) {
      sentinelShortfall += s.missing;
    } else {
      fixedShortfalls.push(s);
    }
  }

  const totalFixedMissing = fixedShortfalls.reduce(
    (sum, s) => sum + s.missing,
    0,
  );

  return {
    hasSkippedJars,
    skippedNote: hasSkippedJars
      ? "Công thức trỏ tới hũ đã xoá, các dòng đó đã được bỏ qua."
      : null,
    sentinelShortfall,
    unallocatedRemainderNote:
      sentinelShortfall > 0
        ? `Phần dư ${vnd(sentinelShortfall)} đang nằm ở Chưa chia.`
        : null,
    fixedShortfalls,
    totalFixedMissing,
  };
}

export interface SplitDisplayRow {
  jarId: string;
  name: string;
  icon: string | null;
  color: string | null;
  amount: number;
  defaultAmount: number;
  tag: string;
  isRemainder: boolean;
  editable: boolean;
  edited: boolean;
  note: string | null;
  lack: number;
}

export interface InteractiveSplitResult {
  displayRows: SplitDisplayRow[];
  applyLines: JarAmountLine[];
  totalAllocated: number;
  canApply: boolean;
  fixedMissingTotal: number;
  fixedWantTotal: number;
  notices: AllocationNotices;
}

/**
 * Tính lại bảng chia khi người dùng bấm sửa số tiền "chỉ lần này" trên từng hũ.
 * Dòng `remainder` tự nhận phần còn lại; mục tiêu con nhận theo bước 4 của `allocateIncome`.
 */
export function recomputeInteractiveSplit(params: {
  amount: number;
  rule: IncomeRule | null;
  preview: AllocationPreview;
  openJars: readonly JarView[];
  overridesByJarId: Readonly<Record<string, number>>;
}): InteractiveSplitResult {
  const { amount, rule, preview, openJars, overridesByJarId } = params;
  const openMap = new Map(openJars.map((j) => [j.id, j]));
  const notices = inspectAllocationPreview(preview, openMap);

  const goalsByParent = new Map<string, JarView[]>();
  for (const j of openJars) {
    for (const child of j.children) {
      if (
        child.kind === "goal" &&
        child.status !== "closed" &&
        child.parentId &&
        (child.feedBps !== null || child.feedMonthly !== null) &&
        child.target !== null
      ) {
        const list = goalsByParent.get(child.parentId) ?? [];
        list.push(child);
        goalsByParent.set(child.parentId, list);
      }
    }
  }
  const activeGoals = preview.goalInputs;

  // Xây dựng rule hiệu lực cho lần chia tương tác từ các hũ còn mở.
  const liveRuleLines: IncomeRuleLine[] = (rule?.lines ?? []).filter((l) =>
    openMap.has(l.jarId),
  );
  const hasLiveRemainder = liveRuleLines.some(
    (l) => l.kind === "remainder" && overridesByJarId[l.jarId] === undefined,
  );

  // Nếu có rule có remainder và không bị xoá: dùng đúng `preview` của core khi
  // chưa sửa tay để giữ một nguồn sự thật cho quota tháng; chỉ chạy lại
  // `allocateIncome` khi người dùng có sửa số tiền "chỉ lần này".
  if (liveRuleLines.length > 0 && hasLiveRemainder) {
    const hasOverrides = liveRuleLines.some(
      (l) => overridesByJarId[l.jarId] !== undefined,
    );
    const effectiveLines: IncomeRuleLine[] = liveRuleLines.map((l) => {
      const ov = overridesByJarId[l.jarId];
      if (ov !== undefined) {
        return { jarId: l.jarId, kind: "fixed", value: Math.max(0, ov) };
      }
      return l;
    });

    const result = hasOverrides
      ? allocateIncome(amount, effectiveLines, activeGoals)
      : { lines: preview.lines, shortfalls: preview.shortfalls };
    const amountByJar = new Map(result.lines.map((l) => [l.jarId, l.amount]));
    const shortfallByJar = new Map(
      result.shortfalls.map((s) => [s.jarId, s.missing]),
    );
    const defaultByJar = new Map(preview.lines.map((l) => [l.jarId, l.amount]));

    let fixedWantTotal = 0;
    let fixedMissingTotal = 0;

    const displayRows: SplitDisplayRow[] = effectiveLines.map((line, idx) => {
      const jar = openMap.get(line.jarId);
      const origLine = liveRuleLines[idx];
      const isRem = line.kind === "remainder";
      const edited = overridesByJarId[line.jarId] !== undefined;
      const netAmt = amountByJar.get(line.jarId) ?? 0;

      // Tổng phần nạp vào hũ mẹ + các mục tiêu con (trước bước 4)
      const childGoals = goalsByParent.get(line.jarId) ?? [];
      let goalSum = 0;
      const goalNotes: string[] = [];
      for (const g of childGoals) {
        const gAmt = amountByJar.get(g.id) ?? 0;
        if (gAmt > 0) {
          goalSum += gAmt;
          goalNotes.push(
            `trong đó ${vnd(gAmt)} vào ${g.name} (${g.feedMonthly != null ? `tách ${vnd(g.feedMonthly)}/tháng` : bpsToPercentText(g.feedBps ?? 0)})`,
          );
        }
      }
      const grossAmt = netAmt + goalSum;
      const lack = shortfallByJar.get(line.jarId) ?? 0;
      if (line.kind === "fixed") {
        fixedWantTotal += line.value;
        fixedMissingTotal += lack;
      }

      let note: string | null = null;
      if (lack > 0 && line.kind === "fixed") {
        note =
          grossAmt > 0
            ? `thiếu ${vnd(lack)} so với ${vnd(line.value)}`
            : `lần này chưa nhận · thiếu ${vnd(lack)}`;
      } else if (goalNotes.length > 0) {
        note = goalNotes.join(" · ");
      } else if (isRem && effectiveLines.length > 1) {
        note =
          grossAmt > 0 ? "mọi đồng lẻ về đây" : "lần này không còn phần lẻ";
      }

      const tag = edited
        ? "đã sửa · lần này"
        : isRem
          ? "phần còn lại"
          : origLine?.kind === "percent"
            ? bpsToPercentText(origLine.value)
            : "số chẵn";

      const defaultGross =
        (defaultByJar.get(line.jarId) ?? 0) +
        childGoals.reduce((s, g) => s + (defaultByJar.get(g.id) ?? 0), 0);

      return {
        jarId: line.jarId,
        name: jar?.name ?? "Hũ",
        icon: jar?.icon ?? null,
        color: jar?.color ?? null,
        amount: grossAmt,
        defaultAmount: defaultGross,
        tag,
        isRemainder: isRem,
        editable: !isRem,
        edited,
        note,
        lack,
      };
    });

    const totalAllocated = result.lines.reduce((s, l) => s + l.amount, 0);
    return {
      displayRows: visibleSplitRows(displayRows),
      applyLines: result.lines,
      totalAllocated,
      canApply: result.lines.length > 0 && totalAllocated === amount,
      fixedMissingTotal,
      fixedWantTotal,
      notices,
    };
  }

  // Fallback khi hũ remainder đã xoá hoặc preview không theo rule đầy đủ.
  const baseLines = visibleOpenAllocationLines(preview, openMap);
  const applyLines: JarAmountLine[] = baseLines.map((l) => ({
    jarId: l.jarId,
    amount: overridesByJarId[l.jarId] ?? l.amount,
  }));
  const displayRows: SplitDisplayRow[] = applyLines.map((l, idx) => {
    const jar = openMap.get(l.jarId);
    const edited = overridesByJarId[l.jarId] !== undefined;
    return {
      jarId: l.jarId,
      name: jar?.name ?? "Hũ",
      icon: jar?.icon ?? null,
      color: jar?.color ?? null,
      amount: l.amount,
      defaultAmount: baseLines[idx]?.amount ?? l.amount,
      tag: edited ? "đã sửa · lần này" : "gợi ý",
      isRemainder: false,
      editable: true,
      edited,
      note: null,
      lack: 0,
    };
  });
  const totalAllocated = applyLines.reduce((s, l) => s + l.amount, 0);

  return {
    displayRows,
    applyLines,
    totalAllocated,
    canApply: applyLines.length > 0 && totalAllocated === amount,
    fixedMissingTotal: notices.totalFixedMissing,
    fixedWantTotal: 0,
    notices,
  };
}
