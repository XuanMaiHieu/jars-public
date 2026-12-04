import {
  categories,
  jarCategories,
  jarEntries,
  jarOverrides,
  jars,
  transactions,
} from "@jars/db";
import { and, eq, gte, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { type JarsDb, type JarsTx, runTx } from "../../db";
import { JarsError } from "../../domain/errors";
import { jarCategoryId, jarOverrideId } from "../../domain/ids";
import { jarAssignSchema, uuidSchema } from "../../domain/schemas";
import { parseOrThrow, type ServiceContext } from "../context";
import { type JarRow, liveJarRow, liveJarsOrdered } from "./shared";

export function insertJarTransfer(
  tx: JarsTx,
  ctx: ServiceContext,
  opts: {
    fromJarId: string;
    toJarId: string;
    amount: number;
    occurredAt: string;
    stamp: string;
    note: string;
  },
): void {
  if (opts.amount === 0) return;
  const group = ctx.newId();
  tx.insert(jarEntries)
    .values([
      {
        id: ctx.newId(),
        jarId: opts.fromJarId,
        kind: "transfer",
        amount: -opts.amount,
        occurredAt: opts.occurredAt,
        sourceTxId: null,
        transferGroup: group,
        note: opts.note,
        updatedAt: opts.stamp,
        deletedAt: null,
        origin: ctx.origin,
      },
      {
        id: ctx.newId(),
        jarId: opts.toJarId,
        kind: "transfer",
        amount: opts.amount,
        occurredAt: opts.occurredAt,
        sourceTxId: null,
        transferGroup: group,
        note: opts.note,
        updatedAt: opts.stamp,
        deletedAt: null,
        origin: ctx.origin,
      },
    ])
    .run();
}

export function insertJarRelease(
  tx: JarsTx,
  ctx: ServiceContext,
  opts: {
    jarId: string;
    amount: number;
    occurredAt: string;
    stamp: string;
    note: string;
  },
): void {
  if (opts.amount === 0) return;
  tx.insert(jarEntries)
    .values({
      id: ctx.newId(),
      jarId: opts.jarId,
      kind: "release",
      amount: -opts.amount,
      occurredAt: opts.occurredAt,
      sourceTxId: null,
      transferGroup: null,
      note: opts.note,
      updatedAt: opts.stamp,
      deletedAt: null,
      origin: ctx.origin,
    })
    .run();
}

/**
 * Khi một hũ bị xoá hoặc đóng, mọi override còn sống trỏ tới nó sẽ rơi về
 * hũ mở của danh mục. Chuyển bù phần chi override đó từ hũ bị xoá/đóng sang
 * hũ danh mục mới gánh (hoặc release về Chưa chia) để giữ đúng bất biến.
 */
export function compensateFallenOverrides(
  tx: JarsTx,
  ctx: ServiceContext,
  opts: {
    closingJar: JarRow;
    untilVn: string;
    stamp: string;
    note: string;
    catToJarAfter: ReadonlyMap<string, JarRow>;
  },
): string[] {
  const startIso = `${opts.closingJar.startDate}T00:00:00+07:00`;
  const rows = tx
    .select({
      categoryId: transactions.categoryId,
      day: transactions.occurredAt,
      amount: transactions.amount,
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .innerJoin(
      jarOverrides,
      and(
        eq(jarOverrides.transactionId, transactions.id),
        isNull(jarOverrides.deletedAt),
        eq(jarOverrides.jarId, opts.closingJar.id),
      ),
    )
    .where(
      and(
        isNull(transactions.deletedAt),
        eq(categories.type, "expense"),
        gte(transactions.occurredAt, startIso),
        lte(transactions.occurredAt, opts.untilVn),
      ),
    )
    .all();

  const movedByDest = new Map<string, number>();
  let releaseAmount = 0;

  for (const r of rows) {
    const destJar = opts.catToJarAfter.get(r.categoryId);
    const txDay = r.day.slice(0, 10);
    if (destJar && txDay >= destJar.startDate) {
      movedByDest.set(
        destJar.id,
        (movedByDest.get(destJar.id) ?? 0) + r.amount,
      );
    } else {
      releaseAmount += r.amount;
    }
  }

  const touched: string[] = [];
  for (const [destId, amt] of movedByDest.entries()) {
    insertJarTransfer(tx, ctx, {
      fromJarId: opts.closingJar.id,
      toJarId: destId,
      amount: amt,
      occurredAt: opts.untilVn,
      stamp: opts.stamp,
      note: opts.note,
    });
    touched.push(destId);
  }
  if (releaseAmount > 0) {
    insertJarRelease(tx, ctx, {
      jarId: opts.closingJar.id,
      amount: releaseAmount,
      occurredAt: opts.untilVn,
      stamp: opts.stamp,
      note: opts.note,
    });
  }
  return touched;
}

export function reorderJars(
  db: JarsDb,
  ctx: ServiceContext,
  ids: string[],
): void {
  const list = parseOrThrow(z.array(uuidSchema), ids);
  if (new Set(list).size !== list.length) {
    throw new JarsError("VALIDATION", "Danh sách hũ bị trùng");
  }
  runTx(db, (tx) => {
    const byId = new Map(liveJarsOrdered(tx).map((j) => [j.id, j]));
    for (const id of list) {
      if (!byId.has(id)) {
        throw new JarsError("NOT_FOUND", `Jar ${id} not found`);
      }
    }
    for (const [index, id] of list.entries()) {
      if (byId.get(id)?.sortOrder === index) continue;
      tx.update(jars)
        .set({ sortOrder: index, updatedAt: ctx.now(), origin: ctx.origin })
        .where(eq(jars.id, id))
        .run();
    }
  });
}

export function setCategoryJar(
  db: JarsDb,
  ctx: ServiceContext,
  categoryId: string,
  jarId: string | null,
): void {
  const catId = parseOrThrow(uuidSchema, categoryId);
  const parsed = parseOrThrow(jarAssignSchema, { jarId });
  runTx(db, (tx) => {
    const cat = tx
      .select()
      .from(categories)
      .where(and(eq(categories.id, catId), isNull(categories.deletedAt)))
      .get();
    if (!cat) {
      throw new JarsError("NOT_FOUND", `Category ${catId} not found`);
    }
    if (cat.type !== "expense") {
      throw new JarsError("VALIDATION", "Chỉ danh mục chi mới được gán vào hũ");
    }

    const rowId = jarCategoryId(catId);
    const now = ctx.now();

    if (parsed.jarId === null) {
      tx.update(jarCategories)
        .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
        .where(
          and(eq(jarCategories.id, rowId), isNull(jarCategories.deletedAt)),
        )
        .run();
      return;
    }

    const jar = liveJarRow(tx, parsed.jarId);
    if (jar.kind !== "spend" || jar.status === "closed") {
      throw new JarsError(
        "VALIDATION",
        "Chỉ được gán danh mục vào hũ chi tiêu đang hoạt động",
      );
    }

    tx.insert(jarCategories)
      .values({
        id: rowId,
        categoryId: catId,
        jarId: parsed.jarId,
        updatedAt: now,
        deletedAt: null,
        origin: ctx.origin,
      })
      .onConflictDoUpdate({
        target: jarCategories.id,
        set: {
          jarId: parsed.jarId,
          updatedAt: now,
          deletedAt: null,
          origin: ctx.origin,
        },
      })
      .run();
  });
}

export function setTransactionJar(
  db: JarsDb,
  ctx: ServiceContext,
  transactionId: string,
  jarId: string | null,
): void {
  const txId = parseOrThrow(uuidSchema, transactionId);
  const parsed = parseOrThrow(jarAssignSchema, { jarId });
  runTx(db, (tx) => {
    const tRow = tx
      .select({
        id: transactions.id,
        categoryId: transactions.categoryId,
        type: categories.type,
      })
      .from(transactions)
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(and(eq(transactions.id, txId), isNull(transactions.deletedAt)))
      .get();
    if (!tRow) {
      throw new JarsError("NOT_FOUND", `Transaction ${txId} not found`);
    }
    if (tRow.type !== "expense") {
      throw new JarsError(
        "VALIDATION",
        "Chỉ giao dịch chi mới được gắn sang hũ khác",
      );
    }

    const rowId = jarOverrideId(txId);
    const now = ctx.now();

    if (parsed.jarId === null) {
      tx.update(jarOverrides)
        .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
        .where(and(eq(jarOverrides.id, rowId), isNull(jarOverrides.deletedAt)))
        .run();
      return;
    }

    const jar = liveJarRow(tx, parsed.jarId);
    if (jar.kind === "saving" || jar.status === "closed") {
      throw new JarsError(
        "VALIDATION",
        "Không thể gắn giao dịch chi vào hũ Tăng trưởng hoặc hũ đã đóng",
      );
    }

    tx.insert(jarOverrides)
      .values({
        id: rowId,
        transactionId: txId,
        jarId: parsed.jarId,
        updatedAt: now,
        deletedAt: null,
        origin: ctx.origin,
      })
      .onConflictDoUpdate({
        target: jarOverrides.id,
        set: {
          jarId: parsed.jarId,
          updatedAt: now,
          deletedAt: null,
          origin: ctx.origin,
        },
      })
      .run();
  });
}
