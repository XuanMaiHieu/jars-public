import {
  BUDGET_PERIODS,
  BUDGET_ROLLOVERS,
  BUDGET_SCOPES,
  CATEGORY_TYPES,
  INVESTMENT_ASSETS,
  INVESTMENT_ENTRY_KINDS,
  INVESTMENT_PRODUCTS,
  INVESTMENT_PROVIDERS,
  JAR_ENTRY_KINDS,
  JAR_KINDS,
  JAR_STATUSES,
  LOAN_DIRECTIONS,
} from "@jars/db";
import { z } from "zod";
import { normalizeCategoryName } from "./category-name";

export const NOTE_MAX_LENGTH = 500;
export const CATEGORY_NAME_MAX_LENGTH = 40;

export const categoryTypeSchema = z.enum(CATEGORY_TYPES);

export const uuidSchema = z.uuid();

/** Integer VND, > 0, within the safe-integer range. */
export const amountSchema = z
  .number()
  .refine(Number.isSafeInteger, { error: "Số tiền phải là số nguyên" })
  .refine((n) => n > 0, { error: "Số tiền phải lớn hơn 0" });

/** ISO 8601 date-time carrying an offset (`+07:00` or `Z`). */
export const occurredAtSchema = z.iso.datetime({ offset: true });

/** Trimmed, <= 500 chars; empty or missing becomes null. */
export const noteSchema = z
  .string()
  .trim()
  .max(NOTE_MAX_LENGTH)
  .nullish()
  .transform((v) => (v === undefined || v === null || v === "" ? null : v));

export const categoryNameSchema = z
  .string()
  .transform(normalizeCategoryName)
  .pipe(z.string().min(1).max(CATEGORY_NAME_MAX_LENGTH));

export const categoryIconSchema = z.string().regex(/^[a-z0-9_]+$/);
export const categoryColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const transactionInputSchema = z.object({
  occurredAt: occurredAtSchema,
  categoryId: uuidSchema,
  amount: amountSchema,
  note: noteSchema,
});
/** For `updateTransaction`: every field optional; absent keys stay absent. */
export const transactionPatchSchema = transactionInputSchema.partial();

export const categoryInputSchema = z.object({
  name: categoryNameSchema,
  type: categoryTypeSchema,
  icon: categoryIconSchema.nullish().transform((v) => v ?? null),
  color: categoryColorSchema.nullish().transform((v) => v ?? null),
  sortOrder: z.number().int().min(0).optional(),
});
export const categoryPatchSchema = categoryInputSchema.partial();

/** Checkpoint amount: integer VND, may be zero or negative (PRD-02 §2.2). */
export const checkpointAmountSchema = z
  .number()
  .refine(Number.isSafeInteger, { error: "Số tiền phải là số nguyên" });

export const checkpointInputSchema = z.object({
  at: occurredAtSchema,
  amount: checkpointAmountSchema,
  note: noteSchema,
});
export const checkpointPatchSchema = checkpointInputSchema.partial();

export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** `YYYY-MM-DD` that is a real calendar date. */
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
    },
    { error: "Ngày không hợp lệ" },
  );

// ── Ngân sách (PRD-04, ADR 18) ──
export const BUDGET_NAME_MAX_LENGTH = 40;
export const budgetPeriodSchema = z.enum(BUDGET_PERIODS);
export const budgetScopeSchema = z.enum(BUDGET_SCOPES);
export const budgetRolloverSchema = z.enum(BUDGET_ROLLOVERS);
export const budgetNameSchema = z
  .string()
  .transform(normalizeCategoryName)
  .pipe(z.string().min(1).max(BUDGET_NAME_MAX_LENGTH));
/** Unique + sorted, so the stored JSON is canonical (one LWW cell). */
export const budgetCategoryIdsSchema = z
  .array(uuidSchema)
  .transform((ids) => [...new Set(ids)].sort());
export const alertPctSchema = z.number().int().min(1).max(100);

const budgetFields = {
  name: budgetNameSchema,
  icon: categoryIconSchema.nullish().transform((v) => v ?? null),
  color: categoryColorSchema.nullish().transform((v) => v ?? null),
  period: budgetPeriodSchema,
  scope: budgetScopeSchema,
  categoryIds: budgetCategoryIdsSchema.default([]),
  startDate: dateSchema,
  endDate: dateSchema.nullish().transform((v) => v ?? null),
  rollover: budgetRolloverSchema.default("none"),
  alertPct: alertPctSchema.default(80),
};

type BudgetShape = {
  period?: string;
  scope?: string;
  categoryIds?: string[];
  startDate?: string;
  endDate?: string | null;
};
/** Cross-field rules shared by create and (merged) update (PRD-04 §3.1). */
export function budgetShapeIssues(b: BudgetShape): string[] {
  const issues: string[] = [];
  if (b.scope !== "all" && b.categoryIds && b.categoryIds.length === 0)
    issues.push("Chọn ít nhất một danh mục");
  if (b.period === "custom" && !b.endDate)
    issues.push("Ngân sách theo đợt cần ngày kết thúc");
  if (b.endDate && b.startDate && b.endDate < b.startDate)
    issues.push("Ngày kết thúc phải sau ngày bắt đầu");
  return issues;
}

export const budgetInputSchema = z
  .object({ ...budgetFields, amount: amountSchema })
  .superRefine((b, ctx) => {
    for (const message of budgetShapeIssues(b))
      ctx.addIssue({ code: "custom", message });
  });
/**
 * `updateBudget`: every field optional. `amount` writes `budget_amounts`
 * from the period chosen by `amountFrom` (default the current one, PRD-04 §5.4);
 * older periods keep their limit. Cross-field rules are checked on the merged row.
 */
export const budgetPatchSchema = z.object({
  name: budgetNameSchema.optional(),
  icon: categoryIconSchema.nullish(),
  color: categoryColorSchema.nullish(),
  period: budgetPeriodSchema.optional(),
  scope: budgetScopeSchema.optional(),
  categoryIds: budgetCategoryIdsSchema.optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.nullish(),
  rollover: budgetRolloverSchema.optional(),
  alertPct: alertPctSchema.optional(),
  amount: amountSchema.optional(),
  amountFrom: z.enum(["current", "next"]).optional(),
});
export const budgetSuggestQuerySchema = z.object({
  scope: budgetScopeSchema,
  categoryIds: budgetCategoryIdsSchema.default([]),
  period: budgetPeriodSchema,
});

// ── Mượn · nợ (PRD-05, ADR 19) ──
export const LOAN_PERSON_MAX_LENGTH = 60;
export const loanDirectionSchema = z.enum(LOAN_DIRECTIONS);
export const loanPersonSchema = z
  .string()
  .transform(normalizeCategoryName)
  .pipe(z.string().min(1).max(LOAN_PERSON_MAX_LENGTH));

/**
 * `createLoan`: the loan plus its first principal entry (`amount`,
 * `occurredAt`). `note` belongs to the LOAN (what it is for); the first
 * entry's note is null.
 */
export const loanInputSchema = z.object({
  direction: loanDirectionSchema,
  person: loanPersonSchema,
  amount: amountSchema,
  occurredAt: occurredAtSchema,
  dueDate: dateSchema.nullish().transform((v) => v ?? null),
  note: noteSchema,
});
export const loanPatchSchema = z.object({
  person: loanPersonSchema.optional(),
  dueDate: dateSchema.nullish(),
  note: noteSchema.optional(),
});
/** `addLoanEntry`: lend/borrow more (`principal`) or a (partial) repayment. */
export const loanEntryInputSchema = z.object({
  kind: z.enum(["principal", "repayment"]),
  amount: amountSchema,
  occurredAt: occurredAtSchema,
  note: noteSchema,
});
/**
 * `settleLoan` (outstanding must be > 0, else VALIDATION):
 * `paid` = one final `repayment` of the outstanding at `occurredAt`;
 * `forgive` = one `forgive` entry of the outstanding at `occurredAt`
 * (recorded for the timeline, but no money moves: balance unchanged).
 */
export const loanSettleSchema = z.object({
  mode: z.enum(["paid", "forgive"]),
  occurredAt: occurredAtSchema,
});
/**
 * `updateLoanEntry`: `kind` cannot change (delete + add instead). A change
 * that makes the outstanding negative → VALIDATION.
 */
export const loanEntryPatchSchema = z.object({
  amount: amountSchema.optional(),
  occurredAt: occurredAtSchema.optional(),
  note: noteSchema.optional(),
});
/** `convertTransactionsToLoans` (PRD-05 §4). Each item turns one expense into a lend principal. */
export const loanConversionInputSchema = z.object({
  items: z
    .array(
      z.object({
        transactionId: uuidSchema,
        person: loanPersonSchema,
        dueDate: dateSchema.nullish().transform((v) => v ?? null),
      }),
    )
    .min(1),
});

// ── Hũ (PRD-04 v2, ADR 20) ──
export const JAR_NAME_MAX_LENGTH = 40;
export const INCOME_RULE_NAME_MAX_LENGTH = 40;
/** Basis points: 10000 = 100%. */
export const BPS_MAX = 10_000;
export const jarKindSchema = z.enum(JAR_KINDS);
export const jarStatusSchema = z.enum(JAR_STATUSES);
export const jarEntryKindSchema = z.enum(JAR_ENTRY_KINDS);
export const jarNameSchema = z
  .string()
  .transform(normalizeCategoryName)
  .pipe(z.string().min(1).max(JAR_NAME_MAX_LENGTH));
/** Integer basis points 0..10000. */
export const bpsSchema = z.number().int().min(0).max(BPS_MAX);
/** Integer VND, ≥ 0, within the safe-integer range. */
export const nonNegativeAmountSchema = z
  .number()
  .refine(Number.isSafeInteger, { error: "Số tiền phải là số nguyên" })
  .refine((n) => n >= 0, { error: "Số tiền không được âm" });

/** Recurring goal period in months (PRD-08 §2.2). */
export const RENEW_MONTHS_MAX = 36;
export const renewMonthsSchema = z.number().int().min(1).max(RENEW_MONTHS_MAX);

type JarShape = {
  kind?: string;
  parentId?: string | null;
  startDate?: string;
  target?: number | null;
  deadline?: string | null;
  feedBps?: number | null;
  feedMonthly?: number | null;
  renewMonths?: number | null;
  cycleStart?: string | null;
  monthlyLimit?: number | null;
};
/**
 * Cross-field rules shared by create and (merged) update (PRD-04 v2 §4.6):
 * a goal has `target`, `deadline`, `feedBps`; other kinds have none of them
 * and no parent. A goal MAY lose its parent (parent deleted, §8 #11), so the
 * parent is required only on create (`jarInputSchema`). "Parent is Tăng trưởng,
 * Hưởng thụ, Quà & Lễ, Sức khỏe or Thiết yếu" and "Σ feed_bps of a parent ≤ 100%"
 * need the DB: checked by the service (J-13).
 */
export function jarShapeIssues(j: JarShape): string[] {
  const issues: string[] = [];
  if (j.kind === "goal") {
    if (j.target == null) issues.push("Hũ mục tiêu cần số tiền mục tiêu");
    if (j.deadline == null) issues.push("Hũ mục tiêu cần hạn");
    if ((j.feedBps == null) === (j.feedMonthly == null))
      issues.push(
        "Hũ mục tiêu cần đúng một cách tách: tỉ lệ hoặc số cố định mỗi tháng",
      );
  } else if (j.kind !== undefined) {
    if (j.parentId != null) issues.push("Chỉ hũ mục tiêu mới có hũ mẹ");
    if (
      j.target != null ||
      j.deadline != null ||
      j.feedBps != null ||
      j.feedMonthly != null ||
      j.renewMonths != null ||
      j.cycleStart != null
    )
      issues.push("Chỉ hũ mục tiêu mới có mục tiêu, hạn và tỉ lệ nhận");
  }
  if (j.kind !== undefined && j.kind !== "spend" && j.monthlyLimit != null)
    issues.push("Chỉ hũ chi tiêu mới đặt được giới hạn chi tháng");
  if (j.deadline && j.startDate && j.deadline < j.startDate)
    issues.push("Hạn phải sau ngày bắt đầu");
  if (j.cycleStart && j.startDate && j.cycleStart < j.startDate)
    issues.push("Mốc kỳ không được trước ngày bắt đầu");
  if (j.deadline && j.cycleStart && j.deadline < j.cycleStart)
    issues.push("Hạn phải từ mốc kỳ trở đi");
  return issues;
}

export const jarInputSchema = z
  .object({
    name: jarNameSchema,
    icon: categoryIconSchema.nullish().transform((v) => v ?? null),
    color: categoryColorSchema.nullish().transform((v) => v ?? null),
    kind: jarKindSchema,
    parentId: uuidSchema.nullish().transform((v) => v ?? null),
    /** Expenses before this day are not counted in the jar (§4.1). */
    startDate: dateSchema,
    target: amountSchema.nullish().transform((v) => v ?? null),
    deadline: dateSchema.nullish().transform((v) => v ?? null),
    feedBps: bpsSchema.nullish().transform((v) => v ?? null),
    feedMonthly: amountSchema.nullish().transform((v) => v ?? null),
    /** Goals only: recurring every N months (PRD-08 §2.2); null = once. */
    renewMonths: renewMonthsSchema.nullish().transform((v) => v ?? null),
    /** Spend jars only: optional monthly spending limit (ADR 27). */
    monthlyLimit: amountSchema.nullish().transform((v) => v ?? null),
    sortOrder: z.number().int().min(0).optional(),
  })
  .superRefine((j, ctx) => {
    if (j.kind === "goal" && j.parentId === null)
      ctx.addIssue({ code: "custom", message: "Hũ mục tiêu cần hũ mẹ" });
    for (const message of jarShapeIssues(j))
      ctx.addIssue({ code: "custom", message });
  });
/**
 * `updateJar`: every field optional; `kind` cannot change. Cross-field rules
 * are checked on the merged row (`jarShapeIssues`). `status: "closed"` on a
 * goal = "Đóng hũ": the service moves the remaining balance to the parent
 * (transfer) or to Chưa chia (release) when there is no live parent.
 */
export const jarPatchSchema = z.object({
  name: jarNameSchema.optional(),
  icon: categoryIconSchema.nullish(),
  color: categoryColorSchema.nullish(),
  parentId: uuidSchema.nullish(),
  startDate: dateSchema.optional(),
  target: amountSchema.nullish(),
  deadline: dateSchema.nullish(),
  feedBps: bpsSchema.nullish(),
  feedMonthly: amountSchema.nullish(),
  renewMonths: renewMonthsSchema.nullish(),
  monthlyLimit: amountSchema.nullish(),
  status: jarStatusSchema.optional(),
});
/**
 * `deleteJar` (PRD §8 #5): where the remaining balance goes (`balanceTo`
 * jar, null = Chưa chia) and which jar takes over its categories
 * (`categoriesTo`; null with live categories → VALIDATION). Its goals
 * become standalone (`parent_id = null`, §8 #11).
 */
export const jarDeleteSchema = z.object({
  balanceTo: uuidSchema.nullish().transform((v) => v ?? null),
  categoriesTo: uuidSchema.nullish().transform((v) => v ?? null),
});
/** Body of `setCategoryJar` / `setTransactionJar`; null = unassign / clear the override. */
export const jarAssignSchema = z.object({ jarId: uuidSchema.nullable() });

/**
 * One line of an income rule (§4.4), in priority order: `fixed` = integer
 * VND ≥ 0; `percent` = basis points of what is left after the fixed lines;
 * `remainder` = everything left (no value).
 */
export const incomeRuleLineSchema = z.discriminatedUnion("kind", [
  z.object({
    jarId: uuidSchema,
    kind: z.literal("fixed"),
    value: nonNegativeAmountSchema,
  }),
  z.object({ jarId: uuidSchema, kind: z.literal("percent"), value: bpsSchema }),
  z.object({ jarId: uuidSchema, kind: z.literal("remainder") }),
]);
const uniqueJarIds = (lines: readonly { jarId: string }[]) =>
  new Set(lines.map((l) => l.jarId)).size === lines.length;
/**
 * Exactly one `remainder` (so the split always sums to the income), Σ
 * percent ≤ 100%, one line per jar (allocate ids are per (income, jar)).
 */
export const incomeRuleLinesSchema = z
  .array(incomeRuleLineSchema)
  .min(1)
  .superRefine((lines, ctx) => {
    const remainders = lines.filter((l) => l.kind === "remainder").length;
    if (remainders !== 1)
      ctx.addIssue({
        code: "custom",
        message: "Cần đúng một dòng “phần còn lại”",
      });
    const bps = lines.reduce(
      (s, l) => (l.kind === "percent" ? s + l.value : s),
      0,
    );
    if (bps > BPS_MAX)
      ctx.addIssue({ code: "custom", message: "Tổng % không được quá 100%" });
    if (!uniqueJarIds(lines))
      ctx.addIssue({ code: "custom", message: "Mỗi hũ chỉ một dòng" });
  });

/** Stored `income_rules.lines` cell → lines (snake_case keys, §7). */
function storedLinesToInput(v: unknown): unknown {
  if (typeof v !== "string") return undefined;
  let raw: unknown;
  try {
    raw = JSON.parse(v);
  } catch {
    return undefined;
  }
  if (!Array.isArray(raw)) return raw;
  return raw.map((l: unknown) => {
    if (typeof l !== "object" || l === null) return l;
    const r = l as Record<string, unknown>;
    return r.value === undefined
      ? { jarId: r.jar_id, kind: r.kind }
      : { jarId: r.jar_id, kind: r.kind, value: r.value };
  });
}
/**
 * Parses + validates the stored `income_rules.lines` JSON cell
 * (`[{"jar_id","kind","value"?}]`). Any problem (bad JSON, unknown kind,
 * two remainders…) fails the parse → the sync marks the row MALFORMED.
 */
export const incomeRuleLinesJsonSchema = z.preprocess(
  storedLinesToInput,
  incomeRuleLinesSchema,
);
/** Canonical stored form of `lines` (inverse of `incomeRuleLinesJsonSchema`). */
export function serializeIncomeRuleLines(
  lines: readonly IncomeRuleLine[],
): string {
  return JSON.stringify(
    lines.map((l) =>
      l.kind === "remainder"
        ? { jar_id: l.jarId, kind: l.kind }
        : { jar_id: l.jarId, kind: l.kind, value: l.value },
    ),
  );
}

/**
 * `saveIncomeRule`: create (no `id`) or replace rule `id`. `categoryIds` =
 * income categories, unique + sorted; `[]` = the default rule. "A category
 * is in at most one rule" and "at most one default rule" need the DB:
 * checked by the service (VALIDATION).
 */
export const incomeRuleInputSchema = z.object({
  id: uuidSchema.optional(),
  name: z
    .string()
    .transform(normalizeCategoryName)
    .pipe(z.string().min(1).max(INCOME_RULE_NAME_MAX_LENGTH)),
  categoryIds: z
    .array(uuidSchema)
    .transform((ids) => [...new Set(ids)].sort())
    .default([]),
  lines: incomeRuleLinesSchema,
  /** Kept for later; v1 always asks (§11 Q2). */
  autoApply: z.boolean().default(false),
  sortOrder: z.number().int().min(0).optional(),
});

/** One jar + amount (integer VND ≥ 0) of a split. */
export const jarAmountLineSchema = z.object({
  jarId: uuidSchema,
  amount: nonNegativeAmountSchema,
});
/**
 * `applyAllocation(txId, lines)`: the (possibly hand-edited) split of one
 * income. One line per jar; zero lines write nothing. Σ amount must equal
 * the income amount → else VALIDATION (service). Re-applying replaces the
 * previous split of that income (ids = `jarAllocationEntryId`).
 */
export const allocationLinesSchema = z
  .array(jarAmountLineSchema)
  .min(1)
  .refine(uniqueJarIds, { error: "Mỗi hũ chỉ một dòng" });
/** `seedJars`: money moved from Chưa chia into jars, each amount > 0. */
export const seedLinesSchema = z
  .array(z.object({ jarId: uuidSchema, amount: amountSchema }))
  .min(1)
  .refine(uniqueJarIds, { error: "Mỗi hũ chỉ một dòng" });
/** `previewAllocation`: an existing income, or an amount + income category (form not saved yet). */
export const previewAllocationQuerySchema = z.union([
  z.object({ txId: uuidSchema }).strict(),
  z.object({ amount: amountSchema, categoryId: uuidSchema }).strict(),
]);
export const jarTransferSchema = z
  .object({
    fromJarId: uuidSchema,
    toJarId: uuidSchema,
    amount: amountSchema,
    note: noteSchema,
  })
  .refine((t) => t.fromJarId !== t.toJarId, {
    error: "Chọn hai hũ khác nhau",
  });

// ── Đầu tư (PRD-06, ADR 21) ──
export const INVESTMENT_NAME_MAX_LENGTH = 60;
export const investmentAssetSchema = z.enum(INVESTMENT_ASSETS);
export const investmentProductSchema = z.enum(INVESTMENT_PRODUCTS);
export const investmentProviderSchema = z.enum(INVESTMENT_PROVIDERS);
export const investmentEntryKindSchema = z.enum(INVESTMENT_ENTRY_KINDS);
export const investmentAssetProductSchema = z
  .object({
    asset: investmentAssetSchema,
    product: investmentProductSchema,
  })
  .superRefine(({ asset, product }, ctx) => {
    const valid =
      asset === "gold"
        ? product === "ring" || product === "sjc"
        : product.startsWith("silver_");
    if (!valid)
      ctx.addIssue({
        code: "custom",
        path: ["product"],
        message: "Sản phẩm không thuộc loại tài sản",
      });
  });
export const investmentNameSchema = z
  .string()
  .transform(normalizeCategoryName)
  .pipe(z.string().min(1).max(INVESTMENT_NAME_MAX_LENGTH));
/** Thousandths of a "chỉ" (1 chỉ = 1000, 1 lượng = 10000): safe integer > 0. */
export const qtyMilliSchema = z
  .number()
  .refine(Number.isSafeInteger, { error: "Số lượng phải là số nguyên" })
  .refine((n) => n > 0, { error: "Số lượng phải lớn hơn 0" });

/**
 * `createInvestment`: one position = one product at one shop (valued only
 * with that shop's prices, PRD-06 §5). `name` defaults to "<sản phẩm> ·
 * <tiệm>". A second LIVE position with the same asset + product + provider
 * → VALIDATION (service).
 */
export const investmentInputSchema = z
  .object({
    asset: investmentAssetSchema.default("gold"),
    product: investmentProductSchema,
    provider: investmentProviderSchema.default("phuquy"),
    name: investmentNameSchema.optional(),
    note: noteSchema,
    sortOrder: z.number().int().min(0).optional(),
  })
  .superRefine(({ asset, product }, ctx) => {
    const valid =
      asset === "gold"
        ? product === "ring" || product === "sjc"
        : product.startsWith("silver_");
    if (!valid)
      ctx.addIssue({
        code: "custom",
        path: ["product"],
        message: "Sản phẩm không thuộc loại tài sản",
      });
  });
/** `updateInvestment`: asset / product / provider cannot change. */
export const investmentPatchSchema = z.object({
  name: investmentNameSchema.optional(),
  note: noteSchema.optional(),
  sortOrder: z.number().int().min(0).optional(),
});
/**
 * `addInvestmentEntry`: `amount` = total VND paid (buy, fees included) or
 * received (sell). A sell above the quantity held at `occurredAt` (or any
 * later instant) → VALIDATION (service).
 */
export const investmentEntryInputSchema = z.object({
  kind: investmentEntryKindSchema,
  qtyMilli: qtyMilliSchema,
  amount: amountSchema,
  occurredAt: occurredAtSchema,
  note: noteSchema,
});
/**
 * `updateInvestmentEntry`: `kind` cannot change (delete + add instead). A
 * change that makes the held quantity negative at ANY instant → VALIDATION.
 */
export const investmentEntryPatchSchema = z.object({
  qtyMilli: qtyMilliSchema.optional(),
  amount: amountSchema.optional(),
  occurredAt: occurredAtSchema.optional(),
  note: noteSchema.optional(),
});
/**
 * `upsertAssetPrice`: end-of-day price of one product at one shop, VND per
 * chỉ. `date` = `YYYY-MM-DD` Vietnam time; `fetchedAt` = when it was read
 * (ISO). Buy-back price ≤ sell price (PRD-06 §5).
 */
export const assetPriceInputSchema = z
  .object({
    provider: investmentProviderSchema,
    product: investmentProductSchema,
    date: dateSchema,
    buy: amountSchema,
    sell: amountSchema,
    fetchedAt: occurredAtSchema,
  })
  .refine(
    (p) =>
      p.product === "ring" || p.product === "sjc" ? true : p.provider !== "pnj",
    {
      error: "PNJ không có giá bạc",
    },
  )
  .refine((p) => p.buy <= p.sell, {
    error: "Giá mua vào phải ≤ giá bán ra",
  });
export const assetPriceQuerySchema = z.object({
  provider: investmentProviderSchema.optional(),
  product: investmentProductSchema.optional(),
  /** `YYYY-MM-DD`, inclusive. */
  from: dateSchema.optional(),
  /** `YYYY-MM-DD`, inclusive. */
  to: dateSchema.optional(),
});
/** Chart range of "Tổng tài sản" (PRD-06 §6): 1T / 3T / 1N / Tất cả. */
export const INVESTMENT_SERIES_RANGES = ["1m", "3m", "1y", "all"] as const;
export const investmentSeriesRangeSchema = z.enum(INVESTMENT_SERIES_RANGES);

export type TransactionInput = z.output<typeof transactionInputSchema>;
export type TransactionPatch = z.output<typeof transactionPatchSchema>;
export type CategoryInput = z.output<typeof categoryInputSchema>;
export type CategoryPatch = z.output<typeof categoryPatchSchema>;
export type CheckpointInput = z.input<typeof checkpointInputSchema>;
export type CheckpointPatch = z.input<typeof checkpointPatchSchema>;
export type BudgetInput = z.input<typeof budgetInputSchema>;
export type BudgetPatch = z.input<typeof budgetPatchSchema>;
export type BudgetSuggestQuery = z.input<typeof budgetSuggestQuerySchema>;
export type LoanInput = z.input<typeof loanInputSchema>;
export type LoanPatch = z.input<typeof loanPatchSchema>;
export type LoanEntryInput = z.input<typeof loanEntryInputSchema>;
export type LoanEntryPatch = z.input<typeof loanEntryPatchSchema>;
export type LoanSettleInput = z.input<typeof loanSettleSchema>;
export type LoanConversionInput = z.input<typeof loanConversionInputSchema>;
export type JarInput = z.input<typeof jarInputSchema>;
export type JarPatch = z.input<typeof jarPatchSchema>;
export type JarDeleteInput = z.input<typeof jarDeleteSchema>;
export type IncomeRuleLine = z.output<typeof incomeRuleLineSchema>;
export type IncomeRuleInput = z.input<typeof incomeRuleInputSchema>;
export type JarAmountLine = z.output<typeof jarAmountLineSchema>;
export type PreviewAllocationQuery = z.input<
  typeof previewAllocationQuerySchema
>;
export type JarTransferInput = z.input<typeof jarTransferSchema>;
export type InvestmentInput = z.input<typeof investmentInputSchema>;
export type InvestmentPatch = z.input<typeof investmentPatchSchema>;
export type InvestmentEntryInput = z.input<typeof investmentEntryInputSchema>;
export type InvestmentEntryPatch = z.input<typeof investmentEntryPatchSchema>;
export type AssetPriceInput = z.input<typeof assetPriceInputSchema>;
export type AssetPriceQuery = z.input<typeof assetPriceQuerySchema>;
export type InvestmentSeriesRange = z.output<
  typeof investmentSeriesRangeSchema
>;
