import { categories, incomeRules, jarEntries, transactions } from "@jars/db";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { JarsDb } from "../../db";
import { JarsError } from "../../domain/errors";
import { previewAllocationQuerySchema } from "../../domain/schemas";
import type { AllocationPreview, IncomeRuleLine } from "../../domain/types";
import {
  type AllocationGoalInput,
  allocateIncome,
  goalFeedOf,
  summarizeGoalCycles,
  toIncomeRule,
} from "../../jars";
import { toVnIso } from "../../time";
import { parseOrThrow, type ServiceContext } from "../context";
import { loadGoalBatchState } from "./goal-batch-state";
import { goalMonthQuota } from "./goal-month-quota";
import { findRuleForCategory } from "./income-rules";
import { openJarsOrdered } from "./shared";

const SENTINEL_REMAINDER_ID = "__deleted_remainder__";

/** Đọc dữ liệu và dựng bản xem trước phân bổ; không ghi DB. */
export function previewAllocation(
  db: JarsDb,
  ctx: ServiceContext,
  q: unknown,
): AllocationPreview {
  const parsed = parseOrThrow(previewAllocationQuerySchema, q);
  let txId: string | undefined;
  let amount: number;
  let categoryId: string;
  let occurredAt: string;

  if ("txId" in parsed) {
    txId = parsed.txId;
    const row = db
      .select({
        amount: transactions.amount,
        categoryId: transactions.categoryId,
        type: categories.type,
        occurredAt: transactions.occurredAt,
      })
      .from(transactions)
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(eq(transactions.id, parsed.txId), isNull(transactions.deletedAt)),
      )
      .get();
    if (!row) {
      throw new JarsError("NOT_FOUND", `Transaction ${parsed.txId} not found`);
    }
    if (row.type !== "income") {
      throw new JarsError("VALIDATION", "Chỉ chia được khoản thu nhập");
    }
    amount = row.amount;
    categoryId = row.categoryId;
    occurredAt = row.occurredAt;
  } else {
    const cat = db
      .select({ id: categories.id, type: categories.type })
      .from(categories)
      .where(
        and(eq(categories.id, parsed.categoryId), isNull(categories.deletedAt)),
      )
      .get();
    if (!cat) {
      throw new JarsError(
        "NOT_FOUND",
        `Category ${parsed.categoryId} not found`,
      );
    }
    if (cat.type !== "income") {
      throw new JarsError("VALIDATION", "Chỉ chia được khoản thu nhập");
    }
    amount = parsed.amount;
    categoryId = parsed.categoryId;
    occurredAt = ctx.now();
  }

  const rules = db
    .select()
    .from(incomeRules)
    .where(isNull(incomeRules.deletedAt))
    .orderBy(asc(incomeRules.sortOrder), asc(incomeRules.id))
    .all()
    .map(toIncomeRule);
  const matched = findRuleForCategory(rules, categoryId);
  if (!matched) {
    return {
      ...(txId !== undefined ? { txId } : {}),
      amount,
      ruleId: null,
      lines: [],
      shortfalls: [],
      goalInputs: [],
    };
  }

  const openJars = openJarsOrdered(db);
  const openMainJarIds = new Set(
    openJars.filter((jar) => jar.kind !== "goal").map((jar) => jar.id),
  );
  const liveRuleLines: IncomeRuleLine[] = [];
  const skippedJarIds: string[] = [];
  for (const line of matched.lines) {
    if (openMainJarIds.has(line.jarId)) liveRuleLines.push(line);
    else skippedJarIds.push(line.jarId);
  }
  if (liveRuleLines.length === 0) {
    return {
      ...(txId !== undefined ? { txId } : {}),
      amount,
      ruleId: matched.id,
      lines: [],
      shortfalls: [],
      skippedJarIds,
      goalInputs: [],
    };
  }

  const untilVn = toVnIso(ctx.now());
  const todayVn = untilVn.slice(0, 10);
  const openGoals = openJars.filter(
    (jar) =>
      jar.kind === "goal" &&
      jar.parentId !== null &&
      goalFeedOf(jar) !== null &&
      jar.target !== null &&
      jar.deadline !== null,
  );
  const quota = goalMonthQuota({
    sourceTxId: txId,
    sourceOccurredAt: occurredAt,
    entries: db
      .select({
        jarId: jarEntries.jarId,
        amount: jarEntries.amount,
        sourceTxId: jarEntries.sourceTxId,
        sourceOccurredAt: transactions.occurredAt,
      })
      .from(jarEntries)
      .innerJoin(transactions, eq(transactions.id, jarEntries.sourceTxId))
      .where(and(eq(jarEntries.kind, "allocate"), isNull(jarEntries.deletedAt)))
      .all(),
  });
  const goalState = loadGoalBatchState(db, openGoals, untilVn, txId);
  const goalInputs: AllocationGoalInput[] = openGoals.flatMap((goal) => {
    const feed = goalFeedOf(goal);
    if (
      goal.parentId === null ||
      goal.target === null ||
      goal.deadline === null ||
      feed === null
    ) {
      return [];
    }
    const balance = goalState.balanceByJar.get(goal.id) ?? 0;
    const summary = summarizeGoalCycles(
      {
        target: goal.target,
        deadline: goal.deadline,
        renewMonths: goal.renewMonths ?? null,
        cycleStart: goal.cycleStart ?? goal.startDate,
        status: goal.status,
        balance,
        spends: goalState.spendsByJar.get(goal.id) ?? [],
        skips: goalState.skipsByJar.get(goal.id) ?? [],
      },
      todayVn,
    );
    return [
      {
        jarId: goal.id,
        parentId: goal.parentId,
        feedBps: feed.kind === "percent" ? feed.bps : null,
        feedMonthly: feed.kind === "monthly" ? feed.amount : null,
        monthReceived: quota.monthReceivedByGoal.get(goal.id) ?? 0,
        deadline: summary.priorityDeadline,
        sortOrder: goal.sortOrder,
        target: goal.target,
        balance,
        room: summary.missing,
        status: goal.status,
      },
    ];
  });

  const hasRemainder = matched.lines.some((line) => line.kind === "remainder");
  const remainderJarId = matched.lines.find(
    (line) => line.kind === "remainder",
  )?.jarId;
  const remainderWasSkipped =
    remainderJarId !== undefined && skippedJarIds.includes(remainderJarId);
  const firstSaving = openJars.find((jar) => jar.kind === "saving");
  const remainderTargetId = remainderWasSkipped
    ? (firstSaving?.id ?? SENTINEL_REMAINDER_ID)
    : !hasRemainder
      ? (firstSaving?.id ?? SENTINEL_REMAINDER_ID)
      : null;
  const remainderAllocationId =
    remainderWasSkipped || remainderTargetId === null
      ? SENTINEL_REMAINDER_ID
      : remainderTargetId;
  const fallbackRemainderId = remainderTargetId ?? SENTINEL_REMAINDER_ID;
  const effectiveRules: IncomeRuleLine[] = remainderWasSkipped
    ? [
        ...liveRuleLines.filter((line) => line.kind !== "remainder"),
        { jarId: remainderAllocationId, kind: "remainder" },
      ]
    : !hasRemainder
      ? [...liveRuleLines, { jarId: fallbackRemainderId, kind: "remainder" }]
      : liveRuleLines;
  const result = allocateIncome(amount, effectiveRules, goalInputs);
  const remainderAmount =
    remainderAllocationId === SENTINEL_REMAINDER_ID
      ? (result.lines.find((line) => line.jarId === SENTINEL_REMAINDER_ID)
          ?.amount ?? 0)
      : 0;
  const outLines = result.lines.filter(
    (line) => line.jarId !== SENTINEL_REMAINDER_ID,
  );
  if (remainderWasSkipped && remainderAmount > 0 && firstSaving) {
    const existingLine = outLines.findIndex(
      (line) => line.jarId === firstSaving.id,
    );
    if (existingLine === -1) {
      outLines.push({ jarId: firstSaving.id, amount: remainderAmount });
    } else {
      const line = outLines[existingLine];
      if (line) {
        outLines[existingLine] = {
          ...line,
          amount: line.amount + remainderAmount,
        };
      }
    }
  }
  const shortfalls =
    remainderAmount > 0 && !firstSaving
      ? [
          ...result.shortfalls,
          { jarId: SENTINEL_REMAINDER_ID, missing: remainderAmount },
        ]
      : result.shortfalls.filter((shortfall) =>
          firstSaving ? shortfall.jarId !== SENTINEL_REMAINDER_ID : true,
        );
  return {
    ...(txId !== undefined ? { txId } : {}),
    amount,
    ruleId: matched.id,
    lines: outLines,
    shortfalls,
    ...(skippedJarIds.length > 0 ? { skippedJarIds } : {}),
    goalInputs,
  };
}
