import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServices } from "@jars/core";
import { categories, transactions } from "@jars/db";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import writeExcelFile from "write-excel-file/node";
import { loadCategoryStyles } from "./category-style";
import {
  categoryId,
  IMPORT_NAMESPACE,
  importRows,
  parseRows,
  transactionId,
} from "./legacy-import";
import { openDb } from "./open-db";
import { readLegacyXlsx } from "./xlsx-reader";

// Fake data only. Never the real export.
const HEADER = ["Ngày", "Phân loại", "Ghi chú", "Số tiền"];
const FAKE_ROWS: (string | null)[][] = [
  ["08:56 14/11/26", "Cafe", "Latte", "-30000"],
  ["08:56 14/11/26", "Cafe", "Latte", "-30000"], // true duplicate
  ["09:00 14/11/26", "Cafe", null, "-15000"],
  ["10:00 1/2/26", "Thưởng", "Tháng 1", "5000000"],
];

let dir: string;
let dbSeq = 0;

async function writeXlsx(rows: (string | null)[][]): Promise<string> {
  const path = join(dir, `fixture-${dbSeq++}.xlsx`);
  const sheet = [HEADER, ...rows].map((r) =>
    r.map((v) => (v === null ? null : { value: v, type: String })),
  );
  await writeExcelFile(sheet).toFile(path);
  return path;
}

function freshDb() {
  const opened = openDb(join(dir, `db-${dbSeq++}.sqlite`));
  return opened;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jars-import-test-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("xlsx reader + parser", () => {
  it("reads rows with spreadsheet row numbers and parses them", async () => {
    const rows = await readLegacyXlsx(await writeXlsx(FAKE_ROWS));
    expect(rows).toHaveLength(4);
    expect(rows[0]?.rowNumber).toBe(2);
    expect(rows[2]?.note).toBeNull();

    const { parsed, errors } = parseRows(rows, loadCategoryStyles());
    expect(errors).toEqual([]);
    expect(parsed[0]).toMatchObject({
      occurredAt: "2026-11-14T08:56:00+07:00",
      type: "expense",
      amount: 30000,
      note: "Latte",
    });
    expect(parsed[2]?.note).toBeNull();
    expect(parsed[3]).toMatchObject({
      occurredAt: "2026-02-01T10:00:00+07:00",
      type: "income",
      amount: 5000000,
    });
  });

  it("rejects a file with a wrong header", async () => {
    const path = join(dir, "bad.xlsx");
    await writeExcelFile([["a", "b", "c", "d"]]).toFile(path);
    await expect(readLegacyXlsx(path)).rejects.toThrow(/header/);
  });
});

describe("deterministic ids", () => {
  it("are stable across calls and use the fixed namespace", () => {
    expect(IMPORT_NAMESPACE).toMatch(/^[0-9a-f-]{36}$/);
    expect(categoryId("Cafe")).toBe(categoryId(" cafe "));
    expect(categoryId("Cafe")).not.toBe(categoryId("Xăng"));
    const f = { date: "d", category: "c", note: "n", amount: "-1" };
    expect(transactionId(f, 0)).toBe(transactionId(f, 0));
    expect(transactionId(f, 0)).not.toBe(transactionId(f, 1));
  });

  it("gives identical rows distinct ids by occurrence index, in file order", async () => {
    const rows = await readLegacyXlsx(await writeXlsx(FAKE_ROWS));
    const a = parseRows(rows, loadCategoryStyles()).parsed;
    const b = parseRows(rows, loadCategoryStyles()).parsed;
    expect(a.map((p) => p.id)).toEqual(b.map((p) => p.id));
    expect(new Set(a.map((p) => p.id)).size).toBe(4);
    const base = {
      date: "08:56 14/11/26",
      category: "Cafe",
      note: "Latte",
      amount: "-30000",
    };
    expect(a[0]?.id).toBe(transactionId(base, 0));
    expect(a[1]?.id).toBe(transactionId(base, 1));
  });
});

describe("importRows", () => {
  it("writes via services with origin import and a single fixed now", async () => {
    const rows = await readLegacyXlsx(await writeXlsx(FAKE_ROWS));
    const { db, close } = freshDb();
    const now = "2026-11-15T01:00:00.000Z";
    const s = importRows(db, rows, { now });
    expect(s).toMatchObject({
      rowsRead: 4,
      categoriesCreated: 2,
      categoriesSkipped: 0,
      transactionsCreated: 4,
      transactionsSkipped: 0,
      totalIncome: 5000000,
      totalExpense: 75000,
    });
    expect(s.errors).toEqual([]);
    const txs = db.select().from(transactions).all();
    expect(txs).toHaveLength(4);
    expect(new Set(txs.map((t) => t.origin))).toEqual(new Set(["import"]));
    expect(new Set(txs.map((t) => t.updatedAt))).toEqual(new Set([now]));
    expect(txs.every((t) => t.occurredAt.endsWith("+07:00"))).toBe(true);
    const cafe = db
      .select()
      .from(categories)
      .where(eq(categories.id, categoryId("Cafe")))
      .get();
    expect(cafe).toMatchObject({
      name: "Cafe",
      type: "expense",
      icon: "coffee",
      color: "#D4A373",
      origin: "import",
    });
    close();
  });

  it("is idempotent: a re-run creates nothing", async () => {
    const rows = await readLegacyXlsx(await writeXlsx(FAKE_ROWS));
    const { db, close } = freshDb();
    importRows(db, rows);
    const second = importRows(db, rows);
    expect(second).toMatchObject({
      categoriesCreated: 0,
      categoriesSkipped: 2,
      transactionsCreated: 0,
      transactionsSkipped: 4,
    });
    expect(db.select().from(transactions).all()).toHaveLength(4);
    close();
  });

  it("never resurrects or overwrites a soft-deleted transaction", async () => {
    const rows = await readLegacyXlsx(await writeXlsx(FAKE_ROWS));
    const { db, close } = freshDb();
    importRows(db, rows);
    const svc = createServices(db, {
      origin: "web",
      now: () => "2026-11-16T00:00:00.000Z",
      newId: () => "unused",
    });
    const victim = db.select().from(transactions).all()[0];
    if (!victim) throw new Error("no rows");
    svc.transactions.softDelete(victim.id);
    const again = importRows(db, rows);
    expect(again.transactionsCreated).toBe(0);
    expect(again.transactionsSkipped).toBe(4);
    const after = db
      .select()
      .from(transactions)
      .where(eq(transactions.id, victim.id))
      .get();
    expect(after?.deletedAt).toBe("2026-11-16T00:00:00.000Z");
    expect(after?.origin).toBe("web");
    close();
  });

  it("dry-run reports the same numbers and writes nothing", async () => {
    const rows = await readLegacyXlsx(await writeXlsx(FAKE_ROWS));
    const { db, close } = freshDb();
    const s = importRows(db, rows, { dryRun: true });
    expect(s.transactionsCreated).toBe(4);
    expect(s.categoriesCreated).toBe(2);
    expect(db.select().from(transactions).all()).toHaveLength(0);
    expect(db.select().from(categories).all()).toHaveLength(0);
    close();
  });

  it("reports a category missing from the style file as a row error", async () => {
    const rows = await readLegacyXlsx(
      await writeXlsx([
        ...FAKE_ROWS,
        ["10:00 2/2/26", "Không có style", null, "-1000"],
      ]),
    );
    const { db, close } = freshDb();
    const s = importRows(db, rows);
    expect(s.errors).toHaveLength(1);
    expect(s.errors[0]).toMatchObject({ row: 6 });
    expect(s.errors[0]?.message).toMatch(/missing from category-style/);
    expect(s.transactionsCreated).toBe(4);
    expect(() => importRows(db, rows, { strict: true })).toThrow(/Row 6/);
    close();
  });

  it("reports a type mismatch (sign vs style type)", async () => {
    const rows = await readLegacyXlsx(
      await writeXlsx([["10:00 2/2/26", "Cafe", null, "1000"]]),
    );
    const { errors } = parseRows(rows, loadCategoryStyles());
    expect(errors[0]?.message).toMatch(/style file but amount sign/);
  });

  it("reports bad date / amount rows with row numbers and keeps going", async () => {
    const rows = await readLegacyXlsx(
      await writeXlsx([
        ["08:56 14/11/26", "Cafe", null, "-30000"],
        ["31/02/26 08:56", "Cafe", null, "-30000"],
        ["09:00 30/2/26", "Cafe", null, "-30000"],
        ["09:00 3/2/26", "Cafe", null, "abc"],
        ["09:00 3/2/26", "Cafe", null, "0"],
        ["09:00 4/2/26", "Cafe", null, "-1.5"],
      ]),
    );
    const { db, close } = freshDb();
    const s = importRows(db, rows);
    expect(s.errors.map((e) => e.row)).toEqual([3, 4, 5, 6, 7]);
    expect(s.errors[0]?.message).toMatch(/bad date/);
    expect(s.errors[2]?.message).toMatch(/bad amount/);
    expect(s.transactionsCreated).toBe(1);
    expect(() => importRows(db, rows, { strict: true })).toThrow(/Row 3/);
    close();
  });
});
