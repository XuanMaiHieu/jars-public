/**
 * `loans`, `loan_entries` end to end (BM-02, ADR 19): two devices (real
 * migrations, real runner) through one in-memory fake Sheet. The jar tabs
 * (ADR 20, J-02): `integration.jars.test.ts`.
 *
 * The loan services are not used here, so records are written straight into
 * SQLite the way a service would (`updated_at` from the device clock,
 * `origin` = device, soft delete only).
 */
import { loanEntries, loans } from "@jars/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createFakeSheets } from "../sheets/fake-sheets";
import {
  CATEGORIES_TAB,
  CHECKPOINTS_TAB,
  LOAN_ENTRIES_TAB,
  LOANS_TAB,
  SYNC_LOG_TAB,
  TAB_JARS,
  TAB_LOAN_ENTRIES,
  TAB_LOANS,
  TRANSACTIONS_TAB,
} from "../sheets/specs";
import type { LoanEntryRecord, LoanRecord } from "./lww-tables";
import {
  cat,
  type Dev,
  dump,
  expectConverged,
  makeClock,
  makeDev,
  nextId,
  quiet,
} from "./test-support/harness";

// ---------------------------------------------------------------------------
// direct writes (what the M-01 services do)

function putLoan(d: Dev, over: Partial<LoanRecord> = {}): LoanRecord {
  const r: LoanRecord = {
    id: nextId(),
    direction: "lend",
    person: "Anh Tuấn",
    note: null,
    dueDate: null,
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
    ...over,
  };
  d.db.insert(loans).values(r).run();
  return r;
}

function editLoan(d: Dev, id: string, patch: Partial<LoanRecord>): void {
  d.db
    .update(loans)
    .set({ ...patch, updatedAt: d.clock.now(), origin: d.name })
    .where(eq(loans.id, id))
    .run();
}

function putEntry(
  d: Dev,
  loanId: string,
  over: Partial<LoanEntryRecord> = {},
): LoanEntryRecord {
  const r: LoanEntryRecord = {
    id: nextId(),
    loanId,
    kind: "principal",
    amount: 1_000_000,
    occurredAt: "2026-11-18T09:00:00+07:00",
    note: null,
    updatedAt: d.clock.now(),
    deletedAt: null,
    origin: d.name,
    ...over,
  };
  d.db.insert(loanEntries).values(r).run();
  return r;
}

/** Soft delete (never a hard delete). */
function softDelete(
  d: Dev,
  table: typeof loans | typeof loanEntries,
  id: string,
): void {
  const at = d.clock.now();
  d.db
    .update(table)
    .set({ deletedAt: at, updatedAt: at, origin: d.name })
    .where(eq(table.id, id))
    .run();
}

async function runAll(...devs: Dev[]): Promise<void> {
  for (const d of devs) {
    const r = await d.runner.run();
    expect(r.ok, `${d.name}: ${r.error ?? ""}`).toBe(true);
  }
}

// ---------------------------------------------------------------------------

describe("loans over the fake sheet (real runner)", () => {
  it("created on web, pulled by Android; tabs get display + machine columns; then quiet", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const l = putLoan(web, { note: "mua xe — trả dần", dueDate: "2026-12-31" });
    const e1 = putEntry(web, l.id, {
      amount: 12_000_000,
      note: "chuyển khoản",
    });
    const e2 = putEntry(web, l.id, { kind: "repayment", amount: 2_000_000 });

    const r = await web.runner.run();
    expect(r).toMatchObject({ ok: true, pushed: 3, conflicts: 0 });
    expect(sheets.rows(TAB_LOANS)).toEqual([
      [...LOANS_TAB.header],
      [
        "Anh Tuấn",
        "Cho mượn",
        10_000_000,
        l.id,
        "lend",
        "Anh Tuấn",
        "mua xe — trả dần",
        "2026-12-31",
        l.updatedAt,
        "",
        "web",
      ],
    ]);
    expect(sheets.rows(TAB_LOAN_ENTRIES).map((row) => row.slice(0, 4))).toEqual(
      [
        [...LOAN_ENTRIES_TAB.header.slice(0, 4)],
        ["Anh Tuấn", "Cho mượn", 12_000_000, e1.id],
        ["Anh Tuấn", "Nhận trả", 2_000_000, e2.id],
      ],
    );

    const android = makeDev("android", sheets, clock);
    expect(await android.runner.run()).toMatchObject({ ok: true, pulled: 3 });
    const w = dump(web.db);
    const an = dump(android.db);
    expect(an.loans).toEqual(w.loans);
    expect(an.loanEntries).toEqual(w.loanEntries);
    expectConverged(sheets, web, android);

    // idempotent: the next cycles write nothing on either side
    for (const d of [web, android, web]) {
      sheets.resetCalls();
      expect(quiet(await d.runner.run())).toBe(true);
      expect(sheets.requestCount()).toMatchObject({ reads: 1, writes: 0 });
    }
  });

  it("same loan edited on both devices offline → the later edit wins everywhere", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const l = putLoan(web);
    await runAll(web, android);

    editLoan(web, l.id, { person: "Tuấn (web)" });
    editLoan(android, l.id, { person: "Tuấn (android)", note: "sau" }); // later
    await runAll(web, android, web, android);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      expect(dump(d.db).loans).toEqual([
        expect.objectContaining({
          person: "Tuấn (android)",
          note: "sau",
          origin: "android",
        }),
      ]);
    }
    expect(sheets.rows(TAB_LOANS)).toHaveLength(2); // one row, updated in place
  });

  it("delete vs edit: a later delete wins; a later edit revives", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const l1 = putLoan(web, { person: "Chị Lan" });
    const l2 = putLoan(web, { person: "Anh Minh" });
    await runAll(web, android);

    // l1: edit (web) then delete (android, later) → deleted
    editLoan(web, l1.id, { note: "hẹn tháng sau" });
    softDelete(android, loans, l1.id);
    // l2: delete (web) then edit (android, later) → alive with the edit
    softDelete(web, loans, l2.id);
    editLoan(android, l2.id, { person: "Anh Minh (bạn cũ)" });
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    for (const d of [web, android]) {
      const byId = new Map(dump(d.db).loans.map((x) => [x.id, x]));
      expect(byId.get(l1.id)?.deletedAt).not.toBeNull();
      expect(byId.get(l2.id)).toMatchObject({
        person: "Anh Minh (bạn cũ)",
        deletedAt: null,
      });
    }
    // tombstone stays on the sheet (soft delete only)
    expect(sheets.rows(TAB_LOANS)).toHaveLength(3);
  });

  it("a sheet without the new tabs (4 tabs, data) gets them on the first cycle", async () => {
    const sheets = createFakeSheets({
      tabs: {
        transactions: [[...TRANSACTIONS_TAB.header]],
        categories: [[...CATEGORIES_TAB.header]],
        sync_log: [[...SYNC_LOG_TAB.header]],
        balance_checkpoints: [[...CHECKPOINTS_TAB.header]],
      },
    });
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const l = putLoan(web);
    putEntry(web, l.id);
    expect(await web.runner.run()).toMatchObject({ ok: true, pushed: 2 });
    expect(sheets.tabTitles()).toEqual([
      "transactions",
      "categories",
      "sync_log",
      "balance_checkpoints",
      "loans",
      "loan_entries",
      "jars",
      "jar_categories",
      "jar_entries",
      "income_rules",
      "jar_overrides",
      "investments",
      "investment_entries",
      "asset_prices",
      "jar_bills",
      "jar_bill_marks",
      "goal_cycle_marks",
    ]);
    expect(sheets.tabTitles()).not.toContain("budgets");
    expect(sheets.rows(TAB_JARS)).toHaveLength(1); // header only
    expectConverged(sheets, web);
  });

  it("a malformed row does not block the cycle and is repaired from the device that has it", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const l = putLoan(web);
    const e = putEntry(web, l.id, { amount: 700_000 });
    await runAll(web);

    // owner types a bad amount (machine column G of row 2) and a bad kind
    // into a row that no device knows
    sheets.editCell(TAB_LOAN_ENTRIES, "G2", 0);
    sheets.editCell(TAB_LOAN_ENTRIES, "D3", nextId());
    sheets.editCell(TAB_LOAN_ENTRIES, "F3", "interest");
    const l2 = putLoan(android, { person: "Mới" });

    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, conflicts: 2 });
    expect(android.runner.status().conflicts).toEqual([
      { reason: "MALFORMED_REMOTE_ROW", count: 2 },
    ]);
    // the rest of the cycle went through: loan pulled, new loan pushed
    expect(
      dump(android.db)
        .loans.map((x) => x.id)
        .sort(),
    ).toEqual([l.id, l2.id].sort());
    expect(dump(android.db).loanEntries).toEqual([]);

    // web knows the entry → overwrites the bad row with its record
    const rw = await web.runner.run();
    expect(rw.ok).toBe(true);
    expect(web.lastPlan?.conflicts).toContainEqual(
      expect.objectContaining({
        reason: "MALFORMED_REMOTE_ROW",
        table: "loan_entries",
        id: e.id,
        repaired: true,
      }),
    );
    expect(sheets.rows(TAB_LOAN_ENTRIES)[1]?.[6]).toBe(700_000);
    await runAll(android);
    expect(dump(android.db).loanEntries.map((x) => x.id)).toEqual([e.id]);
  });

  it("no FK: an entry whose loan row is unreadable is still stored", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const l = putLoan(web);
    const e = putEntry(web, l.id);
    await runAll(web);
    sheets.editCell(TAB_LOANS, "E2", "?"); // direction

    const android = makeDev("android", sheets, clock);
    expect(await android.runner.run()).toMatchObject({ ok: true, pulled: 1 });
    expect(dump(android.db).loans).toEqual([]);
    expect(dump(android.db).loanEntries).toEqual([e]);
  });

  it("display cells are written only with their own row (may stay stale); 2nd cycle writes nothing", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const l = putLoan(web);
    putEntry(web, l.id, { amount: 5_000_000 });
    await runAll(web, android);
    expect(sheets.rows(TAB_LOANS)[1]?.[2]).toBe(5_000_000);

    // repayment on android: only that row is written
    putEntry(android, l.id, { kind: "repayment", amount: 1_500_000 });
    sheets.resetCalls();
    const r = await android.runner.run();
    expect(r).toMatchObject({ ok: true, pushed: 1, pulled: 0 });
    // the loan row was not touched: stale display
    expect(sheets.rows(TAB_LOANS)[1]?.[2]).toBe(5_000_000);
    expect(sheets.rows(TAB_LOAN_ENTRIES)[2]?.slice(0, 3)).toEqual([
      "Anh Tuấn",
      "Nhận trả",
      1_500_000,
    ]);

    // the next write of the loan row itself refreshes "Còn nợ"
    editLoan(android, l.id, { note: "đã trả một phần" });
    await runAll(android);
    expect(sheets.rows(TAB_LOANS)[1]?.[2]).toBe(3_500_000);

    await runAll(web);
    expectConverged(sheets, web, android);
    // idempotent: no write request, pushed = 0, on both devices
    for (const d of [web, android, web, android]) {
      sheets.resetCalls();
      const again = await d.runner.run();
      expect(again).toMatchObject({ ok: true, pushed: 0, pulled: 0 });
      expect(quiet(again)).toBe(true);
      expect(sheets.requestCount().writes).toBe(0);
    }
  });

  it("interleaved writes on loans + core tables converge; 1 read per cycle", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const food = cat(web, "Ăn uống");
    await runAll(web, android);
    const l = putLoan(android, { direction: "borrow", person: "Chị Lan" });
    putEntry(android, l.id, { amount: 3_000 });
    web.svc.checkpoints.create({ at: "2026-11-01T00:00:00+07:00", amount: 9 });
    android.svc.transactions.create({
      occurredAt: "2026-11-14T08:56:00+07:00",
      categoryId: food.id,
      amount: 20_000,
      note: null,
    });
    for (const d of [web, android, web, android]) {
      sheets.resetCalls();
      expect((await d.runner.run()).ok).toBe(true);
      expect(sheets.requestCount().reads).toBe(1);
    }
    expectConverged(sheets, web, android);
    expect(sheets.rows(TAB_LOANS)[1]?.slice(0, 3)).toEqual([
      "Chị Lan",
      "Đi mượn",
      3_000,
    ]);
  });
});
