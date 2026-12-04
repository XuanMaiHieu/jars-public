import {
  categories,
  incomeRules,
  jarEntries,
  jars,
  transactions,
} from "@jars/db";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  max,
} from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../../db";
import { JarsError } from "../../domain/errors";
import {
  incomeRuleInputSchema,
  serializeIncomeRuleLines,
  uuidSchema,
} from "../../domain/schemas";
import type { IncomeRule, Origin, UnallocatedIncome } from "../../domain/types";
import { toIncomeRule } from "../../jars";
import { parseOrThrow, type ServiceContext } from "../context";
import { liveRuleRow, openJarsOrdered, type Reader } from "./shared";

export function findRuleForCategory(
  rules: readonly IncomeRule[],
  categoryId: string,
): IncomeRule | null {
  return (
    rules.find((r) => r.categoryIds.includes(categoryId)) ??
    rules.find((r) => r.categoryIds.length === 0) ??
    null
  );
}

export function earlierAllocateDeletedAt(tx: JarsTx, txId: string): string[] {
  return tx
    .select({ deletedAt: jarEntries.deletedAt })
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.sourceTxId, txId),
        eq(jarEntries.kind, "allocate"),
        isNotNull(jarEntries.deletedAt),
      ),
    )
    .all()
    .flatMap((r) => (r.deletedAt === null ? [] : [r.deletedAt]));
}

export function onIncomeTransactionSoftDeleted(
  tx: JarsTx,
  txId: string,
  stamp: string,
  origin: Origin,
  _nowVn: string,
): void {
  tx.update(jarEntries)
    .set({ deletedAt: stamp, updatedAt: stamp, origin })
    .where(
      and(
        eq(jarEntries.sourceTxId, txId),
        eq(jarEntries.kind, "allocate"),
        isNull(jarEntries.deletedAt),
      ),
    )
    .run();
}

export function onIncomeTransactionOccurredAtUpdated(
  tx: JarsTx,
  txId: string,
  occurredAt: string,
  stamp: string,
  origin: Origin,
  _nowVn: string,
): void {
  tx.update(jarEntries)
    .set({ occurredAt, updatedAt: stamp, origin })
    .where(
      and(
        eq(jarEntries.sourceTxId, txId),
        eq(jarEntries.kind, "allocate"),
        isNull(jarEntries.deletedAt),
      ),
    )
    .run();
}

export function onIncomeTransactionRestored(
  tx: JarsTx,
  txId: string,
  txDeletedAt: string,
  stamp: string,
  origin: Origin,
  _nowVn: string,
): void {
  tx.update(jarEntries)
    .set({ deletedAt: null, updatedAt: stamp, origin })
    .where(
      and(
        eq(jarEntries.sourceTxId, txId),
        eq(jarEntries.kind, "allocate"),
        eq(jarEntries.deletedAt, txDeletedAt),
      ),
    )
    .run();
}

export function listUnallocatedIncomeRows(r: Reader): UnallocatedIncome[] {
  const openJars = openJarsOrdered(r);
  const firstStart = openJars.reduce<string | null>(
    (min, j) => (min === null || j.startDate < min ? j.startDate : min),
    null,
  );
  if (firstStart === null) return [];

  const rules = r
    .select()
    .from(incomeRules)
    .where(isNull(incomeRules.deletedAt))
    .orderBy(asc(incomeRules.sortOrder), asc(incomeRules.id))
    .all()
    .map(toIncomeRule);
  if (rules.length === 0) return [];

  const startIso = `${firstStart}T00:00:00+07:00`;
  const allocatedTxIds = new Set(
    r
      .select({ sourceTxId: jarEntries.sourceTxId })
      .from(jarEntries)
      .where(
        and(
          eq(jarEntries.kind, "allocate"),
          isNull(jarEntries.deletedAt),
          isNotNull(jarEntries.sourceTxId),
        ),
      )
      .all()
      .flatMap((x) => (x.sourceTxId === null ? [] : [x.sourceTxId])),
  );

  const incomeTxs = r
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      categoryId: transactions.categoryId,
      amount: transactions.amount,
      note: transactions.note,
      updatedAt: transactions.updatedAt,
      deletedAt: transactions.deletedAt,
      origin: transactions.origin,
      categoryName: categories.name,
      categoryType: categories.type,
      categoryIcon: categories.icon,
      categoryColor: categories.color,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(categories.type, "income"),
        gte(transactions.occurredAt, startIso),
      ),
    )
    .orderBy(desc(transactions.occurredAt), desc(transactions.updatedAt))
    .all();

  const out: UnallocatedIncome[] = [];
  for (const row of incomeTxs) {
    if (allocatedTxIds.has(row.id)) continue;
    const rule = findRuleForCategory(rules, row.categoryId);
    if (!rule) continue;
    const {
      categoryName,
      categoryType,
      categoryIcon,
      categoryColor,
      ...txFields
    } = row;
    out.push({
      transaction: {
        ...txFields,
        category: {
          name: categoryName,
          type: categoryType,
          icon: categoryIcon,
          color: categoryColor,
        },
      },
      ruleId: rule.id,
    });
  }
  return out;
}

export function listIncomeRules(db: JarsDb): IncomeRule[] {
  return db
    .select()
    .from(incomeRules)
    .where(isNull(incomeRules.deletedAt))
    .orderBy(asc(incomeRules.sortOrder), asc(incomeRules.id))
    .all()
    .map(toIncomeRule);
}

export function saveIncomeRule(
  db: JarsDb,
  ctx: ServiceContext,
  input: unknown,
): IncomeRule {
  const data = parseOrThrow(incomeRuleInputSchema, input);
  return runTx(db, (tx) => {
    if (data.id !== undefined) {
      liveRuleRow(tx, data.id);
    }

    if (data.categoryIds.length > 0) {
      const cats = tx
        .select({ id: categories.id, type: categories.type })
        .from(categories)
        .where(
          and(
            inArray(categories.id, data.categoryIds),
            isNull(categories.deletedAt),
          ),
        )
        .all();
      const catMap = new Map(cats.map((c) => [c.id, c.type]));
      for (const cid of data.categoryIds) {
        const cType = catMap.get(cid);
        if (cType === undefined) {
          throw new JarsError("NOT_FOUND", `Category ${cid} not found`);
        }
        if (cType !== "income") {
          throw new JarsError(
            "VALIDATION",
            "Công thức chia chỉ áp dụng cho danh mục thu",
          );
        }
      }
    }

    const lineJarIds = data.lines.map((l) => l.jarId);
    const jarRows = tx
      .select()
      .from(jars)
      .where(and(inArray(jars.id, lineJarIds), isNull(jars.deletedAt)))
      .all();
    const jarMap = new Map(jarRows.map((j) => [j.id, j]));
    for (const jid of lineJarIds) {
      const j = jarMap.get(jid);
      if (!j) throw new JarsError("NOT_FOUND", `Jar ${jid} not found`);
      if (j.kind === "goal" || j.status === "closed") {
        throw new JarsError(
          "VALIDATION",
          "Công thức chia chỉ chọn các hũ chính đang hoạt động",
        );
      }
    }

    const otherRules = tx
      .select()
      .from(incomeRules)
      .where(isNull(incomeRules.deletedAt))
      .all()
      .filter((r) => r.id !== data.id)
      .map(toIncomeRule);

    if (data.categoryIds.length === 0) {
      if (otherRules.some((r) => r.categoryIds.length === 0)) {
        throw new JarsError(
          "VALIDATION",
          "Đã có công thức mặc định cho thu nhập khác",
        );
      }
    } else {
      const used = new Set(otherRules.flatMap((r) => r.categoryIds));
      for (const cid of data.categoryIds) {
        if (used.has(cid)) {
          throw new JarsError(
            "VALIDATION",
            "Mỗi danh mục thu chỉ thuộc một công thức",
          );
        }
      }
    }

    const serializedCats = JSON.stringify(data.categoryIds);
    const serializedLines = serializeIncomeRuleLines(data.lines);
    const autoApply = data.autoApply ? 1 : 0;

    if (data.id !== undefined) {
      const set: Partial<typeof incomeRules.$inferInsert> = {
        name: data.name,
        categoryIds: serializedCats,
        lines: serializedLines,
        autoApply,
        updatedAt: ctx.now(),
        origin: ctx.origin,
      };
      if (data.sortOrder !== undefined) set.sortOrder = data.sortOrder;
      const updated = tx
        .update(incomeRules)
        .set(set)
        .where(eq(incomeRules.id, data.id))
        .returning()
        .get();
      return toIncomeRule(updated);
    }

    let sortOrder = data.sortOrder;
    if (sortOrder === undefined) {
      const last = tx
        .select({ m: max(incomeRules.sortOrder) })
        .from(incomeRules)
        .where(isNull(incomeRules.deletedAt))
        .get();
      sortOrder = (last?.m ?? -1) + 1;
    }
    const inserted = tx
      .insert(incomeRules)
      .values({
        id: ctx.newId(),
        name: data.name,
        categoryIds: serializedCats,
        lines: serializedLines,
        autoApply,
        sortOrder,
        updatedAt: ctx.now(),
        deletedAt: null,
        origin: ctx.origin,
      })
      .returning()
      .get();
    return toIncomeRule(inserted);
  });
}

export function deleteIncomeRule(
  db: JarsDb,
  ctx: ServiceContext,
  id: string,
): void {
  const ruleId = parseOrThrow(uuidSchema, id);
  runTx(db, (tx) => {
    liveRuleRow(tx, ruleId);
    const now = ctx.now();
    tx.update(incomeRules)
      .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
      .where(eq(incomeRules.id, ruleId))
      .run();
  });
}
