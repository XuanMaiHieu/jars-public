import { jarBillMarks, jarBills } from "@jars/db";
import { and, eq, isNull } from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../../db";
import { JarsError } from "../../domain/errors";
import { jarBillPaidMarkId, jarBillSkipMarkId } from "../../domain/ids";
import type { JarBillMark } from "../../domain/jar-plan-types";
import { uuidSchema } from "../../domain/schemas";
import {
  billPaidInputSchema,
  billSkipInputSchema,
} from "../../domain/schemas.jar-plans";
import { computeBillPaid, isBillActiveInMonth } from "../../jars/bills";
import { bumpedTimestamp } from "../../sync/instant";
import { toVnIso } from "../../time";
import { parseOrThrow, type ServiceContext } from "../context";
import { assertEligiblePaidTx, loadBillTxs } from "./bill-txs";
import { assertLiveSpendJar, type JarBillRow, liveBillRow } from "./bills";
import {
  type JarRow,
  liveCategoryJarMap,
  liveJarsOrdered,
  openJarsOrdered,
  type Reader,
} from "./shared";

/** Đọc mark `paid` còn sống của một giao dịch (nếu khoản cố định cũng còn sống). */
export function getTransactionBillMark(
  r: Reader,
  txId: string,
): JarBillMark | null {
  const id = parseOrThrow(uuidSchema, txId);
  const paidId = jarBillPaidMarkId(id);
  const row = r
    .select({ mark: jarBillMarks })
    .from(jarBillMarks)
    .innerJoin(
      jarBills,
      and(eq(jarBills.id, jarBillMarks.billId), isNull(jarBills.deletedAt)),
    )
    .where(
      and(
        eq(jarBillMarks.id, paidId),
        eq(jarBillMarks.kind, "paid"),
        isNull(jarBillMarks.deletedAt),
      ),
    )
    .get();
  return row?.mark ?? null;
}

export function markBillPaid(
  db: JarsDb,
  ctx: ServiceContext,
  input: unknown,
): JarBillMark {
  const data = parseOrThrow(billPaidInputSchema, input);
  return runTx(db, (tx) => {
    const { bill, jar } = assertActiveBillInMonth(tx, data.billId, data.month);
    const now = ctx.now();
    const todayVn = toVnIso(now).slice(0, 10);
    assertEligiblePaidTx(
      tx,
      data.transactionId,
      bill.jarId,
      jar.startDate,
      data.month,
      todayVn,
    );

    const paidId = jarBillPaidMarkId(data.transactionId);
    const existingPaid = findBillMarkById(tx, paidId);
    assertNoActiveConflict(tx, existingPaid, data.billId, data.force);

    const skipId = jarBillSkipMarkId(data.billId, data.month);
    const existingSkip = findBillMarkById(tx, skipId);
    const earlierTs = [existingPaid?.updatedAt, existingSkip?.updatedAt].filter(
      (v): v is string => v !== undefined,
    );
    const stamp = bumpedTimestamp(now, earlierTs);

    if (existingSkip && existingSkip.deletedAt === null) {
      softDeleteBillMark(tx, skipId, stamp, ctx.origin);
    }

    return upsertBillMark(tx, {
      id: paidId,
      billId: data.billId,
      month: data.month,
      kind: "paid",
      transactionId: data.transactionId,
      stamp,
      origin: ctx.origin,
    });
  });
}

export function skipBill(
  db: JarsDb,
  ctx: ServiceContext,
  input: unknown,
): JarBillMark {
  const data = parseOrThrow(billSkipInputSchema, input);
  return runTx(db, (tx) => {
    const { bill, jar } = assertActiveBillInMonth(tx, data.billId, data.month);
    const now = ctx.now();
    const todayVn = toVnIso(now).slice(0, 10);
    assertNoValidPaidInMonth(tx, bill, jar.startDate, data.month, todayVn);

    const skipId = jarBillSkipMarkId(data.billId, data.month);
    const existing = findBillMarkById(tx, skipId);
    const stamp = bumpedTimestamp(now, existing ? [existing.updatedAt] : []);

    return upsertBillMark(tx, {
      id: skipId,
      billId: data.billId,
      month: data.month,
      kind: "skip",
      transactionId: null,
      stamp,
      origin: ctx.origin,
    });
  });
}

export function unmarkBill(
  db: JarsDb,
  ctx: ServiceContext,
  markId: string,
): void {
  const id = parseOrThrow(uuidSchema, markId);
  runTx(db, (tx) => {
    const cur = tx
      .select()
      .from(jarBillMarks)
      .where(and(eq(jarBillMarks.id, id), isNull(jarBillMarks.deletedAt)))
      .get();
    if (!cur) throw new JarsError("NOT_FOUND", `JarBillMark ${id} not found`);
    const stamp = bumpedTimestamp(ctx.now(), [cur.updatedAt]);
    softDeleteBillMark(tx, id, stamp, ctx.origin);
  });
}

function assertActiveBillInMonth(
  tx: JarsTx,
  billId: string,
  month: string,
): { bill: JarBillRow; jar: JarRow } {
  const bill = liveBillRow(tx, billId);
  const jar = assertLiveSpendJar(tx, bill.jarId);
  if (!isBillActiveInMonth(bill, month)) {
    throw new JarsError(
      "VALIDATION",
      "Khoản cố định không áp dụng trong tháng này",
    );
  }
  return { bill, jar };
}

function findBillMarkById(tx: JarsTx, id: string): JarBillMark | undefined {
  return tx.select().from(jarBillMarks).where(eq(jarBillMarks.id, id)).get();
}

function softDeleteBillMark(
  tx: JarsTx,
  id: string,
  stamp: string,
  origin: ServiceContext["origin"],
): void {
  tx.update(jarBillMarks)
    .set({ deletedAt: stamp, updatedAt: stamp, origin })
    .where(eq(jarBillMarks.id, id))
    .run();
}

function assertNoActiveConflict(
  tx: JarsTx,
  existingPaid: JarBillMark | undefined,
  targetBillId: string,
  force: boolean | undefined,
): void {
  if (
    !existingPaid ||
    existingPaid.deletedAt !== null ||
    existingPaid.billId === targetBillId ||
    force
  ) {
    return;
  }
  const otherBill = tx
    .select({ name: jarBills.name })
    .from(jarBills)
    .where(eq(jarBills.id, existingPaid.billId))
    .get();
  const otherName = otherBill?.name ?? existingPaid.billId;
  throw new JarsError(
    "CONFLICT",
    `Giao dịch đang gắn cho khoản "${otherName}"`,
    {
      details: {
        existingMarkId: existingPaid.id,
        existingBillId: existingPaid.billId,
        existingBillName: otherName,
        existingMonth: existingPaid.month,
      },
    },
  );
}

function assertNoValidPaidInMonth(
  tx: JarsTx,
  bill: JarBillRow,
  jarStartDate: string,
  month: string,
  todayVn: string,
): void {
  const marks = tx
    .select()
    .from(jarBillMarks)
    .where(
      and(
        eq(jarBillMarks.billId, bill.id),
        eq(jarBillMarks.month, month),
        isNull(jarBillMarks.deletedAt),
      ),
    )
    .all();
  const paidTxIds = marks
    .filter((m) => m.kind === "paid" && m.transactionId !== null)
    .map((m) => m.transactionId as string);
  const liveJarIds = new Set(liveJarsOrdered(tx).map((j) => j.id));
  const openJarIds = new Set(openJarsOrdered(tx).map((j) => j.id));
  const catToJar = liveCategoryJarMap(tx, openJarIds);
  const txList = loadBillTxs(tx, paidTxIds, liveJarIds, catToJar);
  const paidSummary = computeBillPaid(
    bill,
    month,
    jarStartDate,
    todayVn,
    marks,
    txList,
  );
  if (paidSummary.paidAmount > 0) {
    throw new JarsError(
      "VALIDATION",
      "Khoản này đã có giao dịch chi trong tháng, không thể bỏ qua",
    );
  }
}

function upsertBillMark(
  tx: JarsTx,
  row: {
    id: string;
    billId: string;
    month: string;
    kind: "paid" | "skip";
    transactionId: string | null;
    stamp: string;
    origin: ServiceContext["origin"];
  },
): JarBillMark {
  const { id, stamp, ...fields } = row;
  const values = { ...fields, updatedAt: stamp, deletedAt: null };
  return tx
    .insert(jarBillMarks)
    .values({ id, ...values })
    .onConflictDoUpdate({ target: jarBillMarks.id, set: values })
    .returning()
    .get();
}
