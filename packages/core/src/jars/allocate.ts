import { z } from "zod";
import { JarsError } from "../domain/errors";
import type {
  AllocationGoalInput,
  IncomeRuleLine,
  JarAmountLine,
} from "../domain/types";

const BPS_MAX = 10_000;
const BPS_DENOMINATOR = 10_000n;

export type { AllocationGoalInput };
export type AllocationRule = IncomeRuleLine;

export interface JarShortfall {
  jarId: string;
  missing: number;
}

export interface AllocationResult {
  lines: JarAmountLine[];
  shortfalls: JarShortfall[];
  /** Các hũ mục tiêu active vừa chạm/vượt target sau lần chia này. */
  reachedGoalIds: string[];
}

export const jarIdSchema = z
  .string()
  .refine((s) => s.trim().length > 0, { error: "jarId không được rỗng" });

export const positiveVndSchema = z
  .number()
  .refine(Number.isSafeInteger, {
    error: "Số tiền phải là số nguyên an toàn",
  })
  .refine((n) => n > 0, { error: "Số tiền phải lớn hơn 0" });

export const nonNegativeVndSchema = z
  .number()
  .refine(Number.isSafeInteger, {
    error: "Giá trị fixed phải là số nguyên an toàn",
  })
  .refine((n) => n >= 0, { error: "Giá trị fixed không được âm" });

export const safeVndSchema = z.number().refine(Number.isSafeInteger, {
  error: "Số tiền phải là số nguyên an toàn",
});

export const basisPointsSchema = z
  .number()
  .refine(Number.isSafeInteger, {
    error: "Basis point phải là số nguyên an toàn",
  })
  .refine((n) => n >= 0 && n <= BPS_MAX, {
    error: "Basis point phải nằm trong khoảng 0..10000",
  });

const fixedRuleSchema = z.object({
  jarId: jarIdSchema,
  kind: z.literal("fixed"),
  value: nonNegativeVndSchema,
});

const percentRuleSchema = z.object({
  jarId: jarIdSchema,
  kind: z.literal("percent"),
  value: basisPointsSchema,
});

const remainderRuleSchema = z.object({
  jarId: jarIdSchema,
  kind: z.literal("remainder"),
});

export const allocationRuleSchema = z.discriminatedUnion("kind", [
  fixedRuleSchema,
  percentRuleSchema,
  remainderRuleSchema,
]);

export const allocationRulesSchema = z
  .array(allocationRuleSchema)
  .min(1)
  .superRefine((rules, ctx) => {
    let remainderCount = 0;
    let totalBps = 0;
    const seen = new Set<string>();

    for (const rule of rules) {
      if (seen.has(rule.jarId)) {
        ctx.addIssue({
          code: "custom",
          message: "Mỗi hũ chỉ một dòng",
        });
      }
      seen.add(rule.jarId);
      if (rule.kind === "remainder") {
        remainderCount += 1;
      } else if (rule.kind === "percent") {
        totalBps += rule.value;
      }
    }

    if (remainderCount !== 1) {
      ctx.addIssue({
        code: "custom",
        message: "Phải có đúng 1 dòng remainder",
      });
    }

    if (totalBps > BPS_MAX) {
      ctx.addIssue({
        code: "custom",
        message: "Tổng percent không được vượt quá 10000 basis point",
      });
    }
  });

const allocationGoalSchema = z.object({
  jarId: jarIdSchema,
  parentId: jarIdSchema,
  feedBps: basisPointsSchema.nullable(),
  feedMonthly: positiveVndSchema.nullable().optional(),
  monthReceived: nonNegativeVndSchema.optional(),
  deadline: z.string().optional(),
  sortOrder: z.number().int().min(0).optional(),
  target: positiveVndSchema,
  balance: safeVndSchema,
  room: nonNegativeVndSchema.optional(),
  status: z.enum(["active", "reached", "closed"]).optional(),
});

export const allocateIncomeInputSchema = z
  .object({
    amount: positiveVndSchema,
    rules: allocationRulesSchema,
    goals: z.array(allocationGoalSchema).default([]),
  })
  .superRefine((data, ctx) => {
    const ruleJarIds = new Set(data.rules.map((r) => r.jarId));
    const activeGoalIds = new Set<string>();
    const bpsByParent = new Map<string, number>();

    for (const goal of data.goals) {
      if (goal.status === "closed") continue;
      if (activeGoalIds.has(goal.jarId) || ruleJarIds.has(goal.jarId)) {
        ctx.addIssue({
          code: "custom",
          message: "Trùng hũ mục tiêu trong công thức chia",
        });
      }
      activeGoalIds.add(goal.jarId);
      if ((goal.feedBps === null) === ((goal.feedMonthly ?? null) === null)) {
        ctx.addIssue({
          code: "custom",
          message: "Mục tiêu cần đúng một cách tách",
        });
        continue;
      }
      const nextBps =
        (bpsByParent.get(goal.parentId) ?? 0) + (goal.feedBps ?? 0);
      if (nextBps > BPS_MAX) {
        ctx.addIssue({
          code: "custom",
          message: "Tổng feed_bps của một hũ mẹ không được vượt quá 10000",
        });
      }
      bpsByParent.set(goal.parentId, nextBps);
    }
  });

/**
 * Chia khoản thu nhập `amount` (số nguyên VND > 0) vào các hũ theo danh sách `rules` và `goals`:
 * 1. Nạp các dòng `fixed` theo đúng thứ tự ưu tiên; thiếu tiền ghi nhận vào `shortfalls`.
 * 2. Phần còn lại R sau `fixed` chia cho các dòng `percent` bằng `floor(R * bp / 10000)` dùng `BigInt`.
 * 3. Dòng `remainder` duy nhất nhận toàn bộ phần lẻ còn lại.
 * 4. Bước 4 (mục tiêu, PRD §4.6): mỗi hũ mẹ nhận X trích cho các mục tiêu active của nó
 *    Mục tiêu % lấy `floor(X * feed_bps / 10000)` trước. Phần còn lại cấp cho
 *    mục tiêu cố định theo hạn gần nhất, không vượt quota tháng hay target.
 *    Tổng mọi dòng luôn bằng đúng `amount`.
 */
export function allocateIncome(
  amount: number,
  rules: readonly IncomeRuleLine[],
  goals: readonly AllocationGoalInput[] = [],
): AllocationResult {
  const parsedResult = allocateIncomeInputSchema.safeParse({
    amount,
    rules,
    goals,
  });
  if (!parsedResult.success) {
    throw new JarsError("VALIDATION", parsedResult.error.message, {
      details: parsedResult.error.issues,
    });
  }
  const parsed = parsedResult.data;

  const amounts = parsed.rules.map(() => 0);
  const shortfalls: JarShortfall[] = [];

  // Bước 1: nạp các dòng fixed theo thứ tự mảng.
  let remaining = parsed.amount;
  for (const [i, rule] of parsed.rules.entries()) {
    if (rule.kind !== "fixed") continue;
    const granted = Math.min(remaining, rule.value);
    const missing = rule.value - granted;
    if (missing > 0) {
      shortfalls.push({ jarId: rule.jarId, missing });
    }
    amounts[i] = granted;
    remaining -= granted;
  }

  // Bước 2: chia phần còn lại R cho các dòng percent bằng BigInt để tránh sai số float.
  const poolAfterFixed = BigInt(remaining);
  let allocatedPercent = 0;
  let remainderIndex = -1;

  for (const [i, rule] of parsed.rules.entries()) {
    if (rule.kind === "percent") {
      const share = Number(
        (poolAfterFixed * BigInt(rule.value)) / BPS_DENOMINATOR,
      );
      amounts[i] = share;
      allocatedPercent += share;
    } else if (rule.kind === "remainder") {
      remainderIndex = i;
    }
  }

  // Bước 3: dòng remainder nhận toàn bộ phần lẻ còn lại.
  amounts[remainderIndex] = remaining - allocatedPercent;

  // Bước 4: trích sang các hũ mục tiêu chưa đóng từ hũ mẹ có trong công thức.
  const goalsByParent = new Map<string, typeof parsed.goals>();
  for (const goal of parsed.goals) {
    if (goal.status === "closed") continue;
    const list = goalsByParent.get(goal.parentId) ?? [];
    list.push(goal);
    goalsByParent.set(goal.parentId, list);
  }

  const fedGoalLines: JarAmountLine[] = [];
  const reachedGoalIds: string[] = [];

  for (const [i, rule] of parsed.rules.entries()) {
    const childGoals = goalsByParent.get(rule.jarId);
    if (!childGoals || childGoals.length === 0) continue;

    const parentGross = amounts[i] ?? 0;
    const parentGrossBig = BigInt(parentGross);
    let parentLeft = parentGross;

    for (const goal of childGoals.filter((g) => g.feedBps !== null)) {
      const rawShare = Number(
        (parentGrossBig * BigInt(goal.feedBps as number)) / BPS_DENOMINATOR,
      );
      const room = goal.room ?? Math.max(0, goal.target - goal.balance);
      const granted = Math.min(rawShare, room, parentLeft);
      parentLeft -= granted;
      fedGoalLines.push({ jarId: goal.jarId, amount: granted });
      if (room === 0 || (granted > 0 && granted >= room)) {
        reachedGoalIds.push(goal.jarId);
      }
    }

    const fixedGoals = childGoals
      .filter((g) => g.feedMonthly != null)
      .sort(
        (a, b) =>
          (a.deadline ?? "9999-12-31").localeCompare(
            b.deadline ?? "9999-12-31",
          ) ||
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          a.jarId.localeCompare(b.jarId),
      );
    for (const goal of fixedGoals) {
      const quotaLeft = Math.max(
        0,
        (goal.feedMonthly as number) - (goal.monthReceived ?? 0),
      );
      const room = goal.room ?? Math.max(0, goal.target - goal.balance);
      const granted = Math.min(parentLeft, quotaLeft, room);
      parentLeft -= granted;
      fedGoalLines.push({ jarId: goal.jarId, amount: granted });
      if (room === 0 || (granted > 0 && granted >= room)) {
        reachedGoalIds.push(goal.jarId);
      }
    }

    amounts[i] = parentLeft;
  }

  const lines: JarAmountLine[] = [
    ...parsed.rules.map((rule, i) => ({
      jarId: rule.jarId,
      amount: amounts[i] ?? 0,
    })),
    ...fedGoalLines,
  ];

  return { lines, shortfalls, reachedGoalIds };
}
