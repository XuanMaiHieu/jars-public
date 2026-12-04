import {
  type Category,
  foldVn,
  type IncomeRuleInput,
  type InvestmentEntryListItem,
  type JarAmountLine,
  type JarInput,
  type LoanEntryListItem,
  type TransactionListItem,
} from "@jars/core";
import { JAR_DEFAULT_TEMPLATES, type JarTemplateKey } from "@jars/ui";

export type SeedAmountsMap = Record<
  Exclude<JarTemplateKey, "tang_truong">,
  number
>;

/** Số dư đầu ngày VN: bỏ các biến động mà sổ hũ sẽ tính lại từ startDate. */
export function openingBalanceForJarSetup(
  balance: number | null,
  startDate: string,
  transactions: readonly TransactionListItem[],
  loanEntries: readonly LoanEntryListItem[],
  investmentEntries: readonly InvestmentEntryListItem[],
): number | null {
  if (balance === null) return null;
  let transactionNet = 0;
  for (const transaction of transactions) {
    if (
      transaction.deletedAt !== null ||
      transaction.occurredAt.slice(0, 10) < startDate
    )
      continue;
    transactionNet +=
      transaction.category.type === "income"
        ? transaction.amount
        : -transaction.amount;
  }
  const loanNet = loanEntries
    .filter(
      (entry) =>
        entry.deletedAt === null && entry.occurredAt.slice(0, 10) >= startDate,
    )
    .reduce((sum, entry) => sum + entry.balanceEffect, 0);
  const investmentNet = investmentEntries
    .filter(
      (entry) =>
        entry.deletedAt === null && entry.occurredAt.slice(0, 10) >= startDate,
    )
    .reduce((sum, entry) => sum + entry.balanceEffect, 0);
  return balance - transactionNet - loanNet - investmentNet;
}

/** Trung bình chi/tháng từ giao dịch sống thuộc đúng 12 tháng đã tải. */
export function averageExpenseByCategory(
  transactions: readonly TransactionListItem[],
  liveExpenseCategoryIds: ReadonlySet<string>,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const transaction of transactions) {
    if (
      transaction.deletedAt !== null ||
      !liveExpenseCategoryIds.has(transaction.categoryId)
    ) {
      continue;
    }
    totals.set(
      transaction.categoryId,
      (totals.get(transaction.categoryId) ?? 0) + transaction.amount,
    );
  }
  return new Map(
    [...totals].map(([id, total]) => [id, Math.floor(total / 12)]),
  );
}

/** Cộng các mức trung bình theo gán hiện tại của màn khởi tạo. */
export function totalAverageByJar(
  categories: readonly Category[],
  averages: ReadonlyMap<string, number>,
  assignments: ReadonlyMap<string, Exclude<JarTemplateKey, "tang_truong">>,
): Map<Exclude<JarTemplateKey, "tang_truong">, number> {
  const totals = new Map<Exclude<JarTemplateKey, "tang_truong">, number>();
  for (const category of categories) {
    if (category.deletedAt !== null || category.type !== "expense") continue;
    const key =
      assignments.get(category.id) ??
      matchExpenseCategoriesToDefaultJars([category])[0]?.templateKey;
    if (key)
      totals.set(
        key,
        (totals.get(key) ?? 0) + (averages.get(category.id) ?? 0),
      );
  }
  return totals;
}

/** Rút gọn VND, làm tròn gần nhất và không cắt số bằng dấu ba chấm. */
export function compactVnd(amount: number): string {
  if (amount >= 1_000_000) {
    const hundredths = Math.floor((amount + 5_000) / 10_000);
    const whole = Math.floor(hundredths / 100);
    const decimal = hundredths % 100;
    if (decimal === 0) return `${whole}tr`;
    const digits = String(decimal).padStart(2, "0").replace(/0$/, "");
    return `${whole},${digits}tr`;
  }
  if (amount >= 1_000) return `${Math.floor((amount + 500) / 1_000)}k`;
  return String(amount);
}

const DEFAULT_INCOME_RULE_LINES = {
  salary: [
    { jarKey: "thiet_yeu", kind: "fixed", value: 6_300_000 },
    { jarKey: "suc_khoe", kind: "fixed", value: 1_450_000 },
    { jarKey: "huong_thu", kind: "fixed", value: 1_500_000 },
    { jarKey: "qua_le", kind: "fixed", value: 1_200_000 },
    { jarKey: "du_phong", kind: "fixed", value: 650_000 },
    { jarKey: "tang_truong", kind: "remainder" },
  ],
  bonus: [
    { jarKey: "huong_thu", kind: "percent", value: 2000 },
    { jarKey: "tang_truong", kind: "remainder" },
  ],
} as const;

const DEFAULT_JAR_NAMES = new Map(
  JAR_DEFAULT_TEMPLATES.map(({ key, name }) => [key, name]),
);
type DefaultIncomeRuleLine =
  | (typeof DEFAULT_INCOME_RULE_LINES.salary)[number]
  | (typeof DEFAULT_INCOME_RULE_LINES.bonus)[number];

function describeRuleLines(lines: readonly DefaultIncomeRuleLine[]): string {
  return lines
    .map((line) => {
      const jarName = DEFAULT_JAR_NAMES.get(line.jarKey);
      if (line.kind === "remainder") return `${jarName} phần còn lại`;
      if (line.kind === "fixed") return `${jarName} ${compactVnd(line.value)}`;
      return `${jarName} ${line.value / 100}%`;
    })
    .join(" · ");
}

/** Mô tả các công thức mặc định từ cùng cấu hình được lưu xuống dữ liệu. */
export function describeDefaultIncomeRules(): string[] {
  return [
    `Lương IT: ${describeRuleLines(DEFAULT_INCOME_RULE_LINES.salary)}`,
    `Thưởng: ${describeRuleLines(DEFAULT_INCOME_RULE_LINES.bonus)}`,
    `Hoàn tiền → 100% ${DEFAULT_JAR_NAMES.get("tang_truong")} · Thu khác → 100% ${DEFAULT_JAR_NAMES.get("tang_truong")}`,
  ];
}

/** Số chia mặc định từng hũ (PRD-04 §11 Q3, chốt 30/11), lấy từ mẫu hũ. */
function templateSeed(key: Exclude<JarTemplateKey, "tang_truong">): number {
  return JAR_DEFAULT_TEMPLATES.find((t) => t.key === key)?.defaultSeed ?? 0;
}

const SEED_KEYS = [
  "du_phong",
  "suc_khoe",
  "qua_le",
  "thiet_yeu",
  "huong_thu",
] as const;

/** Tổng các hũ được điền sẵn (hiện 61,5tr). */
export const Q3_TOTAL = SEED_KEYS.reduce((s, k) => s + templateSeed(k), 0);

/**
 * Chia số dư ban đầu mặc định (Q3 chốt 30/11):
 * Dự phòng 38tr · Quà & Lễ 8tr · Sức khỏe 6,5tr · Thiết yếu 6tr · Hưởng thụ 3tr · còn lại Tăng trưởng.
 * Nếu số dư hiện có < tổng trên (hoặc chưa có mốc chốt) thì để 0 để người dùng tự nhập.
 */
export function buildInitialSeedAmounts(
  balance: number | null,
): SeedAmountsMap {
  const fill = balance !== null && balance >= Q3_TOTAL;
  return {
    du_phong: fill ? templateSeed("du_phong") : 0,
    suc_khoe: fill ? templateSeed("suc_khoe") : 0,
    qua_le: fill ? templateSeed("qua_le") : 0,
    thiet_yeu: fill ? templateSeed("thiet_yeu") : 0,
    huong_thu: fill ? templateSeed("huong_thu") : 0,
  };
}

export interface SeedSummary {
  used: number;
  remainder: number;
  overflow: boolean;
  overAmount: number;
  canSubmit: boolean;
}

export function computeSeedSummary(
  balance: number | null,
  amounts: SeedAmountsMap,
): SeedSummary {
  const used = Object.values(amounts).reduce((s, n) => s + Math.max(0, n), 0);
  if (balance === null) {
    return {
      used,
      remainder: 0,
      overflow: false,
      overAmount: 0,
      canSubmit: used === 0,
    };
  }
  if (balance < 0) {
    return {
      used,
      remainder: balance - used,
      overflow: used > 0,
      overAmount: used,
      canSubmit: used === 0,
    };
  }
  const remainder = balance - used;
  const overflow = remainder < 0;
  return {
    used,
    remainder,
    overflow,
    overAmount: overflow ? -remainder : 0,
    canSubmit: !overflow,
  };
}

/** Chỉ xuất các dòng > 0 (tuân thủ `seedLinesSchema`), gồm Tăng trưởng khi remainder > 0. */
export function buildSeedLines(
  jarIdsByKey: Partial<Record<JarTemplateKey, string>>,
  balance: number | null,
  amounts: SeedAmountsMap,
): JarAmountLine[] {
  const summary = computeSeedSummary(balance, amounts);
  if (!summary.canSubmit) return [];

  const lines: JarAmountLine[] = [];
  for (const [key, amount] of Object.entries(amounts) as [
    Exclude<JarTemplateKey, "tang_truong">,
    number,
  ][]) {
    const jarId = jarIdsByKey[key];
    if (jarId && amount > 0) {
      lines.push({ jarId, amount });
    }
  }
  const growthId = jarIdsByKey.tang_truong;
  if (growthId && summary.remainder > 0) {
    lines.push({ jarId: growthId, amount: summary.remainder });
  }
  return lines;
}

/** Tạo danh sách `JarInput` từ 6 mẫu mặc định, `startDate` luôn là hôm nay (Quy ước #3). */
export function buildDefaultJarInputs(today: string): {
  key: JarTemplateKey;
  input: JarInput;
}[] {
  return JAR_DEFAULT_TEMPLATES.map((tpl, idx) => ({
    key: tpl.key,
    input: {
      name: tpl.name,
      icon: tpl.icon,
      color: tpl.color,
      kind: tpl.kind,
      parentId: null,
      startDate: today,
      target: null,
      deadline: null,
      feedBps: null,
      sortOrder: idx,
    },
  }));
}

function normName(name: string): string {
  return foldVn(name.normalize("NFC"))
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/** Gán mỗi danh mục chi chưa xoá vào hũ mặc định theo tên (mặc định Thiết yếu). */
export function matchExpenseCategoriesToDefaultJars(
  categories: readonly Category[],
): {
  categoryId: string;
  templateKey: Exclude<JarTemplateKey, "tang_truong">;
}[] {
  const lookup = new Map<string, Exclude<JarTemplateKey, "tang_truong">>();
  for (const tpl of JAR_DEFAULT_TEMPLATES) {
    if (tpl.kind !== "spend") continue;
    for (const cName of tpl.defaultCategories) {
      lookup.set(
        normName(cName),
        tpl.key as Exclude<JarTemplateKey, "tang_truong">,
      );
    }
  }

  return categories
    .filter((c) => c.deletedAt === null && c.type === "expense")
    .map((c) => ({
      categoryId: c.id,
      templateKey: lookup.get(normName(c.name)) ?? "thiet_yeu",
    }));
}

/** Tạo bộ công thức mặc định theo PRD-04 §4.4, chỉ gắn danh mục thu hiện có. */
export function buildDefaultIncomeRulesInput(
  incomeCategories: readonly Category[],
  jarIdsByKey: Partial<Record<JarTemplateKey, string>>,
): IncomeRuleInput[] {
  const ty = jarIdsByKey.thiet_yeu;
  const sk = jarIdsByKey.suc_khoe;
  const ht = jarIdsByKey.huong_thu;
  const ql = jarIdsByKey.qua_le;
  const dp = jarIdsByKey.du_phong;
  const tt = jarIdsByKey.tang_truong;
  if (!ty || !sk || !ht || !ql || !dp || !tt) return [];
  const requiredJarId = (key: JarTemplateKey): string => {
    const jarId = jarIdsByKey[key];
    if (!jarId) throw new Error(`Thiếu hũ mặc định: ${key}`);
    return jarId;
  };

  const findCatIds = (names: string[]): string[] => {
    const wanted = new Set(names.map(normName));
    return incomeCategories
      .filter(
        (c) =>
          c.deletedAt === null &&
          c.type === "income" &&
          wanted.has(normName(c.name)),
      )
      .map((c) => c.id);
  };

  const out: IncomeRuleInput[] = [];
  const luongIds = findCatIds(["Lương IT", "Lương"]);
  if (luongIds.length > 0) {
    out.push({
      name: "Lương IT",
      categoryIds: luongIds,
      // PRD-04 §4.4 / Q9 (chốt 30/11, lương 13.056.000 → Tăng trưởng nhận 1.956.000).
      lines: DEFAULT_INCOME_RULE_LINES.salary.map((line) =>
        line.kind === "remainder"
          ? { jarId: requiredJarId(line.jarKey), kind: "remainder" as const }
          : {
              jarId: requiredJarId(line.jarKey),
              kind: "fixed" as const,
              value: line.value,
            },
      ),
      autoApply: false,
    });
  }

  const thuongIds = findCatIds(["Thưởng", "Thưởng Tết"]);
  if (thuongIds.length > 0) {
    out.push({
      name: "Thưởng",
      categoryIds: thuongIds,
      // Q10: 20% Hưởng thụ, còn lại Tăng trưởng.
      lines: DEFAULT_INCOME_RULE_LINES.bonus.map((line) =>
        line.kind === "remainder"
          ? { jarId: requiredJarId(line.jarKey), kind: "remainder" as const }
          : {
              jarId: requiredJarId(line.jarKey),
              kind: "percent" as const,
              value: line.value,
            },
      ),
      autoApply: false,
    });
  }

  const chayXeIds = findCatIds(["Chạy xe"]);
  if (chayXeIds.length > 0) {
    out.push({
      name: "Chạy xe",
      categoryIds: chayXeIds,
      lines: [{ jarId: tt, kind: "remainder" }],
      autoApply: false,
    });
  }

  const hoanTienIds = findCatIds(["Hoàn tiền"]);
  if (hoanTienIds.length > 0) {
    out.push({
      name: "Hoàn tiền",
      categoryIds: hoanTienIds,
      // Q10 / edge #6: Hoàn tiền về Tăng trưởng.
      lines: [{ jarId: tt, kind: "remainder" }],
      autoApply: false,
    });
  }

  const meChoIds = findCatIds(["Mẹ cho"]);
  if (meChoIds.length > 0) {
    out.push({
      name: "Mẹ cho",
      categoryIds: meChoIds,
      lines: [{ jarId: tt, kind: "remainder" }],
      autoApply: false,
    });
  }

  // Công thức mặc định cho mọi danh mục thu khác.
  out.push({
    name: "Thu khác (mặc định)",
    categoryIds: [],
    lines: [{ jarId: tt, kind: "remainder" }],
    autoApply: false,
  });

  return out;
}
