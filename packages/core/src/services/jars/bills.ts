import { categories, jarBills, jars } from "@jars/db";
import { and, asc, eq, isNull, max } from "drizzle-orm";
import { type JarsDb, runTx } from "../../db";
import { JarsError } from "../../domain/errors";
import type { JarBill } from "../../domain/jar-plan-types";
import { uuidSchema } from "../../domain/schemas";
import {
  jarBillInputSchema,
  jarBillPatchSchema,
} from "../../domain/schemas.jar-plans";
import { bumpedTimestamp } from "../../sync/instant";
import { parseOrThrow, type ServiceContext } from "../context";
import { liveJarRow, type Reader } from "./shared";

export type JarBillRow = typeof jarBills.$inferSelect;

export function liveBillRow(r: Reader, id: string): JarBillRow {
  const row = r
    .select()
    .from(jarBills)
    .where(and(eq(jarBills.id, id), isNull(jarBills.deletedAt)))
    .get();
  if (!row) throw new JarsError("NOT_FOUND", `JarBill ${id} not found`);
  return row;
}

export function assertLiveSpendJar(r: Reader, jarId: string) {
  const jar = liveJarRow(r, jarId);
  if (jar.kind !== "spend" || jar.status === "closed") {
    throw new JarsError(
      "VALIDATION",
      "Khoản cố định chỉ thuộc hũ chi tiêu đang hoạt động",
    );
  }
  return jar;
}

function assertExpenseCategory(r: Reader, categoryId: string): void {
  const cat = r
    .select({ id: categories.id, type: categories.type })
    .from(categories)
    .where(and(eq(categories.id, categoryId), isNull(categories.deletedAt)))
    .get();
  if (!cat) {
    throw new JarsError("NOT_FOUND", `Category ${categoryId} not found`);
  }
  if (cat.type !== "expense") {
    throw new JarsError("VALIDATION", "Khoản cố định chỉ gắn danh mục chi");
  }
}

export function listJarBills(r: Reader, jarId?: string): JarBill[] {
  if (jarId !== undefined) {
    const id = parseOrThrow(uuidSchema, jarId);
    return r
      .select()
      .from(jarBills)
      .where(and(eq(jarBills.jarId, id), isNull(jarBills.deletedAt)))
      .orderBy(asc(jarBills.sortOrder), asc(jarBills.id))
      .all();
  }
  return r
    .select({ bill: jarBills })
    .from(jarBills)
    .innerJoin(jars, eq(jars.id, jarBills.jarId))
    .where(
      and(
        isNull(jarBills.deletedAt),
        isNull(jars.deletedAt),
        eq(jars.kind, "spend"),
      ),
    )
    .orderBy(asc(jarBills.sortOrder), asc(jarBills.id))
    .all()
    .map((x) => x.bill);
}

export function createJarBill(
  db: JarsDb,
  ctx: ServiceContext,
  input: unknown,
): JarBill {
  const data = parseOrThrow(jarBillInputSchema, input);
  return runTx(db, (tx) => {
    assertLiveSpendJar(tx, data.jarId);
    if (data.categoryId !== null) {
      assertExpenseCategory(tx, data.categoryId);
    }
    let sortOrder = data.sortOrder;
    if (sortOrder === undefined) {
      const last = tx
        .select({ m: max(jarBills.sortOrder) })
        .from(jarBills)
        .where(and(eq(jarBills.jarId, data.jarId), isNull(jarBills.deletedAt)))
        .get();
      sortOrder = (last?.m ?? -1) + 1;
    }
    return tx
      .insert(jarBills)
      .values({
        id: ctx.newId(),
        jarId: data.jarId,
        name: data.name,
        amount: data.amount,
        dueDay: data.dueDay,
        categoryId: data.categoryId,
        startMonth: data.startMonth,
        endMonth: data.endMonth,
        sortOrder,
        updatedAt: ctx.now(),
        deletedAt: null,
        origin: ctx.origin,
      })
      .returning()
      .get();
  });
}

export function updateJarBill(
  db: JarsDb,
  ctx: ServiceContext,
  id: string,
  patch: unknown,
): JarBill {
  const billId = parseOrThrow(uuidSchema, id);
  const data = parseOrThrow(jarBillPatchSchema, patch);
  return runTx(db, (tx) => {
    const cur = liveBillRow(tx, billId);
    assertLiveSpendJar(tx, cur.jarId);

    const startMonth = data.startMonth ?? cur.startMonth;
    const endMonth =
      data.endMonth === undefined ? cur.endMonth : (data.endMonth ?? null);
    if (endMonth !== null && endMonth < startMonth) {
      throw new JarsError(
        "VALIDATION",
        "Tháng kết thúc phải từ tháng bắt đầu trở đi",
      );
    }
    const categoryId =
      data.categoryId === undefined
        ? cur.categoryId
        : (data.categoryId ?? null);
    if (categoryId !== null && categoryId !== cur.categoryId) {
      assertExpenseCategory(tx, categoryId);
    }

    const stamp = bumpedTimestamp(ctx.now(), [cur.updatedAt]);
    return tx
      .update(jarBills)
      .set({
        name: data.name ?? cur.name,
        amount: data.amount ?? cur.amount,
        dueDay: data.dueDay ?? cur.dueDay,
        categoryId,
        startMonth,
        endMonth,
        sortOrder: data.sortOrder ?? cur.sortOrder,
        updatedAt: stamp,
        origin: ctx.origin,
      })
      .where(eq(jarBills.id, billId))
      .returning()
      .get();
  });
}

export function deleteJarBill(
  db: JarsDb,
  ctx: ServiceContext,
  id: string,
): void {
  const billId = parseOrThrow(uuidSchema, id);
  runTx(db, (tx) => {
    const cur = liveBillRow(tx, billId);
    const stamp = bumpedTimestamp(ctx.now(), [cur.updatedAt]);
    tx.update(jarBills)
      .set({ deletedAt: stamp, updatedAt: stamp, origin: ctx.origin })
      .where(eq(jarBills.id, billId))
      .run();
  });
}
