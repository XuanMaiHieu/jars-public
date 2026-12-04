import {
  BPS_MAX,
  INCOME_RULE_NAME_MAX_LENGTH,
  type IncomeRule,
  type IncomeRuleLine,
  normalizeCategoryName,
} from "@jars/core";
import { vnd } from "./jar-shared";

export interface IncomeRuleDraft {
  id?: string | undefined;
  name: string;
  categoryIds: string[];
  lines: IncomeRuleLine[];
}

export interface RulePreviewRow {
  amount: number;
  lack: number;
}

export interface RulePreviewResult {
  rows: RulePreviewRow[];
  fixedSum: number;
  totalLack: number;
  pctBpsSum: number;
  remainderCount: number;
}

/** Mô phỏng chia khoản thu mẫu cho bản nháp công thức (kể cả khi đang sửa dở). */
export function previewIncomeRuleDraft(
  amount: number,
  lines: readonly IncomeRuleLine[],
): RulePreviewResult {
  const safeAmount = Math.max(0, Math.round(amount));
  const rows: RulePreviewRow[] = lines.map(() => ({ amount: 0, lack: 0 }));

  let remaining = safeAmount;
  let fixedSum = 0;
  let totalLack = 0;

  for (const [i, l] of lines.entries()) {
    if (l.kind !== "fixed") continue;
    const want = Math.max(0, Math.round(l.value));
    fixedSum += want;
    const got = Math.min(remaining, want);
    const lack = want - got;
    remaining -= got;
    totalLack += lack;
    rows[i] = { amount: got, lack };
  }

  const poolAfterFixed = BigInt(remaining);
  let pctAllocated = 0;
  let pctBpsSum = 0;
  let remIdx = -1;
  let remainderCount = 0;

  for (const [i, l] of lines.entries()) {
    if (l.kind === "percent") {
      pctBpsSum += l.value;
      const got = Number((poolAfterFixed * BigInt(l.value)) / 10_000n);
      pctAllocated += got;
      rows[i] = { amount: got, lack: 0 };
    } else if (l.kind === "remainder") {
      remainderCount += 1;
      remIdx = i;
    }
  }

  if (remainderCount === 1 && remIdx >= 0) {
    rows[remIdx] = {
      amount: Math.max(0, remaining - pctAllocated),
      lack: 0,
    };
  }

  return { rows, fixedSum, totalLack, pctBpsSum, remainderCount };
}

export interface RuleValidationResult {
  valid: boolean;
  error: string | null;
  deletedJarIds: string[];
  remainderCount: number;
  pctBpsSum: number;
}

/** Kiểm tra bản nháp công thức chia: Σ% ≤ 100%, đúng 1 phần còn lại, không trùng danh mục. */
export function validateIncomeRuleDraft(
  draft: IncomeRuleDraft,
  openMainJarIds: ReadonlySet<string>,
  otherRules: readonly IncomeRule[],
): RuleValidationResult {
  const name = normalizeCategoryName(draft.name);
  const preview = previewIncomeRuleDraft(0, draft.lines);
  const deletedJarIds = draft.lines
    .map((l) => l.jarId)
    .filter((id) => !openMainJarIds.has(id));

  if (name.length === 0) {
    return {
      valid: false,
      error: "Nhập tên công thức.",
      deletedJarIds,
      remainderCount: preview.remainderCount,
      pctBpsSum: preview.pctBpsSum,
    };
  }
  if (name.length > INCOME_RULE_NAME_MAX_LENGTH) {
    return {
      valid: false,
      error: `Tên tối đa ${INCOME_RULE_NAME_MAX_LENGTH} ký tự.`,
      deletedJarIds,
      remainderCount: preview.remainderCount,
      pctBpsSum: preview.pctBpsSum,
    };
  }
  if (draft.lines.length === 0) {
    return {
      valid: false,
      error: "Thêm ít nhất 1 hũ vào công thức.",
      deletedJarIds,
      remainderCount: preview.remainderCount,
      pctBpsSum: preview.pctBpsSum,
    };
  }
  if (new Set(draft.lines.map((l) => l.jarId)).size !== draft.lines.length) {
    return {
      valid: false,
      error: "Mỗi hũ chỉ xuất hiện một dòng.",
      deletedJarIds,
      remainderCount: preview.remainderCount,
      pctBpsSum: preview.pctBpsSum,
    };
  }
  if (deletedJarIds.length > 0) {
    return {
      valid: false,
      error: "Công thức đang trỏ tới hũ đã xoá. Hãy bỏ dòng đó trước khi lưu.",
      deletedJarIds,
      remainderCount: preview.remainderCount,
      pctBpsSum: preview.pctBpsSum,
    };
  }
  if (preview.remainderCount !== 1) {
    return {
      valid: false,
      error:
        'Chưa có đúng 1 dòng "Phần còn lại". Chọn 1 hũ nhận phần lẻ để tổng luôn bằng số tiền về.',
      deletedJarIds,
      remainderCount: preview.remainderCount,
      pctBpsSum: preview.pctBpsSum,
    };
  }
  if (preview.pctBpsSum > BPS_MAX) {
    return {
      valid: false,
      error: `Tổng các dòng % là ${String(preview.pctBpsSum / 100).replace(".", ",")}%, vượt 100%. Giảm bớt một dòng.`,
      deletedJarIds,
      remainderCount: preview.remainderCount,
      pctBpsSum: preview.pctBpsSum,
    };
  }

  const others = otherRules.filter((r) => r.id !== draft.id);
  if (draft.categoryIds.length === 0) {
    if (others.some((r) => r.categoryIds.length === 0)) {
      return {
        valid: false,
        error: "Đã có công thức mặc định cho danh mục thu khác.",
        deletedJarIds,
        remainderCount: preview.remainderCount,
        pctBpsSum: preview.pctBpsSum,
      };
    }
  } else {
    const used = new Set(others.flatMap((r) => r.categoryIds));
    if (draft.categoryIds.some((id) => used.has(id))) {
      return {
        valid: false,
        error: "Mỗi danh mục thu chỉ thuộc một công thức.",
        deletedJarIds,
        remainderCount: preview.remainderCount,
        pctBpsSum: preview.pctBpsSum,
      };
    }
  }

  return {
    valid: true,
    error: null,
    deletedJarIds,
    remainderCount: preview.remainderCount,
    pctBpsSum: preview.pctBpsSum,
  };
}

/** Đổi kiểu một dòng; nếu chọn `remainder` thì chuyển dòng `remainder` cũ sang `fixed`. */
export function setRuleLineKind(
  lines: readonly IncomeRuleLine[],
  index: number,
  nextKind: IncomeRuleLine["kind"],
  previewAmounts: readonly number[],
): IncomeRuleLine[] {
  const cur = lines[index];
  if (!cur || cur.kind === nextKind) return [...lines];

  return lines.map((line, i) => {
    if (i === index) {
      if (nextKind === "remainder") {
        return { jarId: line.jarId, kind: "remainder" };
      }
      if (nextKind === "percent") {
        return {
          jarId: line.jarId,
          kind: "percent",
          value: line.kind === "percent" ? line.value : 1000,
        };
      }
      const fallback = Math.round((previewAmounts[i] ?? 0) / 100_000) * 100_000;
      return {
        jarId: line.jarId,
        kind: "fixed",
        value: line.kind === "fixed" ? line.value : fallback,
      };
    }
    if (nextKind === "remainder" && line.kind === "remainder") {
      const amt = Math.round((previewAmounts[i] ?? 0) / 100_000) * 100_000;
      return { jarId: line.jarId, kind: "fixed", value: amt };
    }
    return line;
  });
}

export function moveRuleLine(
  lines: readonly IncomeRuleLine[],
  index: number,
  delta: -1 | 1,
): IncomeRuleLine[] {
  const target = index + delta;
  if (target < 0 || target >= lines.length) return [...lines];
  const next = [...lines];
  const a = next[index];
  const b = next[target];
  if (!a || !b) return [...lines];
  next[index] = b;
  next[target] = a;
  return next;
}

export function removeRuleLine(
  lines: readonly IncomeRuleLine[],
  index: number,
): IncomeRuleLine[] {
  if (lines.length <= 1) return [...lines];
  return lines.filter((_, i) => i !== index);
}

export function formatRuleLineDesc(line: IncomeRuleLine): string {
  if (line.kind === "fixed") return `số chẵn ${vnd(line.value)}`;
  if (line.kind === "percent") {
    return `${String(line.value / 100).replace(".", ",")}% phần sau số chẵn`;
  }
  return "phần còn lại";
}
