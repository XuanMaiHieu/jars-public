import { categories, jarEntries, jars, transactions } from "@jars/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../../db";
import { JarsError } from "../../domain/errors";
import { jarAllocationEntryId } from "../../domain/ids";
import {
  allocationLinesSchema,
  jarTransferSchema,
  seedLinesSchema,
  uuidSchema,
} from "../../domain/schemas";
import type {
  JarAmountLine,
  JarEntry,
  JarTransferResult,
} from "../../domain/types";
import { goalRoom } from "../../jars/goal-cycles";
import { bumpedTimestamp } from "../../sync/instant";
import { toVnIso } from "../../time";
import { parseOrThrow, type ServiceContext } from "../context";
import {
  type GoalWithPlan,
  isGoalWithPlan,
  loadGoalBatchState,
  toGoalCycleInput,
} from "./goal-batch-state";
import { type JarRow, liveJarRow } from "./shared";

/** Ghi, thay thế và chuyển các dòng sổ cái của hũ. */
export function applyAllocation(
  db: JarsDb,
  ctx: ServiceContext,
  txId: string,
  lines: JarAmountLine[],
): JarEntry[] {
  const id = parseOrThrow(uuidSchema, txId);
  const parsedLines = parseOrThrow(allocationLinesSchema, lines);
  return runTx(db, (tx) => {
    const incomeTx = loadIncomeTxForAllocation(tx, id, parsedLines);
    const jarMap = loadOpenTargetJars(
      tx,
      parsedLines.map((line) => line.jarId),
      "Không thể chia vào hũ đã đóng",
    );
    const now = softDeletePreviousAllocations(tx, id, ctx);
    const untilVn = toVnIso(now);
    assertGoalRoom(tx, parsedLines, jarMap, untilVn);
    return upsertAllocationEntries(
      tx,
      id,
      incomeTx.occurredAt,
      parsedLines,
      now,
      ctx.origin,
    );
  });
}

export function transferBetweenJars(
  db: JarsDb,
  ctx: ServiceContext,
  input: unknown,
): JarTransferResult {
  const data = parseOrThrow(jarTransferSchema, input);
  return runTx(db, (tx) => {
    const fromJar = liveJarRow(tx, data.fromJarId);
    const toJar = liveJarRow(tx, data.toJarId);
    if (fromJar.status === "closed" || toJar.status === "closed") {
      throw new JarsError("VALIDATION", "Không thể chuyển tiền với hũ đã đóng");
    }
    const now = ctx.now();
    const occurredAt = toVnIso(now);
    const transferGroup = ctx.newId();
    const write = (jarId: string, amount: number) =>
      tx
        .insert(jarEntries)
        .values({
          id: ctx.newId(),
          jarId,
          kind: "transfer",
          amount,
          occurredAt,
          sourceTxId: null,
          transferGroup,
          note: data.note,
          updatedAt: now,
          deletedAt: null,
          origin: ctx.origin,
        })
        .returning()
        .get();
    const entries = [
      write(data.fromJarId, -data.amount),
      write(data.toJarId, data.amount),
    ];
    return { transferGroup, entries };
  });
}

export function seedJars(
  db: JarsDb,
  ctx: ServiceContext,
  lines: JarAmountLine[],
): JarEntry[] {
  const parsedLines = parseOrThrow(seedLinesSchema, lines);
  return runTx(db, (tx) => {
    loadOpenTargetJars(
      tx,
      parsedLines.map((line) => line.jarId),
      "Không thể nạp vào hũ đã đóng",
    );
    const now = ctx.now();
    const occurredAt = toVnIso(now);
    return parsedLines.map((line) =>
      tx
        .insert(jarEntries)
        .values({
          id: ctx.newId(),
          jarId: line.jarId,
          kind: "seed",
          amount: line.amount,
          occurredAt,
          sourceTxId: null,
          transferGroup: null,
          note: null,
          updatedAt: now,
          deletedAt: null,
          origin: ctx.origin,
        })
        .returning()
        .get(),
    );
  });
}

function loadIncomeTxForAllocation(
  tx: JarsTx,
  id: string,
  parsedLines: readonly JarAmountLine[],
) {
  const incomeTx = tx
    .select({
      id: transactions.id,
      amount: transactions.amount,
      occurredAt: transactions.occurredAt,
      type: categories.type,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
    .get();
  if (!incomeTx) {
    throw new JarsError("NOT_FOUND", `Transaction ${id} not found`);
  }
  if (incomeTx.type !== "income") {
    throw new JarsError("VALIDATION", "Chỉ chia được khoản thu nhập");
  }
  const total = parsedLines.reduce((sum, line) => sum + line.amount, 0);
  if (total !== incomeTx.amount) {
    throw new JarsError(
      "VALIDATION",
      "Tổng số tiền chia phải bằng đúng số tiền khoản thu",
    );
  }
  return incomeTx;
}

function loadOpenTargetJars(
  tx: JarsTx,
  jarIds: readonly string[],
  closedMessage: string,
): Map<string, JarRow> {
  const jarRows = tx
    .select()
    .from(jars)
    .where(and(inArray(jars.id, [...jarIds]), isNull(jars.deletedAt)))
    .all();
  const jarMap = new Map(jarRows.map((jar) => [jar.id, jar]));
  for (const jarId of jarIds) {
    const jar = jarMap.get(jarId);
    if (!jar) throw new JarsError("NOT_FOUND", `Jar ${jarId} not found`);
    if (jar.status === "closed") {
      throw new JarsError("VALIDATION", closedMessage);
    }
  }
  return jarMap;
}

function softDeletePreviousAllocations(
  tx: JarsTx,
  sourceTxId: string,
  ctx: ServiceContext,
): string {
  const prevEntries = tx
    .select()
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.sourceTxId, sourceTxId),
        eq(jarEntries.kind, "allocate"),
      ),
    )
    .all();
  const now = bumpedTimestamp(
    ctx.now(),
    prevEntries.flatMap((entry) =>
      entry.deletedAt === null
        ? [entry.updatedAt]
        : [entry.updatedAt, entry.deletedAt],
    ),
  );
  tx.update(jarEntries)
    .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
    .where(
      and(
        eq(jarEntries.sourceTxId, sourceTxId),
        eq(jarEntries.kind, "allocate"),
        isNull(jarEntries.deletedAt),
      ),
    )
    .run();
  return now;
}

function assertGoalRoom(
  tx: JarsTx,
  parsedLines: readonly JarAmountLine[],
  jarMap: ReadonlyMap<string, JarRow>,
  untilVn: string,
): void {
  const checks: { jar: GoalWithPlan; amount: number }[] = [];
  for (const line of parsedLines) {
    if (line.amount === 0) continue;
    const jar = jarMap.get(line.jarId);
    if (isGoalWithPlan(jar)) checks.push({ jar, amount: line.amount });
  }
  if (checks.length === 0) return;

  const state = loadGoalBatchState(
    tx,
    checks.map((c) => c.jar),
    untilVn,
  );
  const todayVn = untilVn.slice(0, 10);
  for (const { jar, amount } of checks) {
    if (amount > goalRoom(toGoalCycleInput(jar, state), todayVn)) {
      throw new JarsError(
        "VALIDATION",
        "Số tiền chia vào hũ mục tiêu không được vượt quá phần còn thiếu",
      );
    }
  }
}

function upsertAllocationEntries(
  tx: JarsTx,
  sourceTxId: string,
  occurredAt: string,
  parsedLines: readonly JarAmountLine[],
  now: string,
  origin: ServiceContext["origin"],
): JarEntry[] {
  const written: JarEntry[] = [];
  for (const line of parsedLines) {
    if (line.amount === 0) continue;
    const row = tx
      .insert(jarEntries)
      .values({
        id: jarAllocationEntryId(sourceTxId, line.jarId),
        jarId: line.jarId,
        kind: "allocate",
        amount: line.amount,
        occurredAt,
        sourceTxId,
        transferGroup: null,
        note: null,
        updatedAt: now,
        deletedAt: null,
        origin,
      })
      .onConflictDoUpdate({
        target: jarEntries.id,
        set: {
          jarId: line.jarId,
          amount: line.amount,
          occurredAt,
          sourceTxId,
          updatedAt: now,
          deletedAt: null,
          origin,
        },
      })
      .returning()
      .get();
    written.push(row);
  }
  return written;
}
