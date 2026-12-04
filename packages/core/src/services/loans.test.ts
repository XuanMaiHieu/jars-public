import * as schema from "@jars/db";
import { loanEntries, loans, transactions } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { JarsError, type JarsErrorCode } from "../domain/errors";
import { looksLikeLoanNote, parseLoanNote } from "../loans/detect";
import {
  daysBetween,
  loanEntryEffect,
  loanStatus,
  loanTotals,
} from "../loans/effect";
import { LocalDataService } from "../local-data-service";
import { createServices } from "./index";

let db: JarsDb;
let seq: number;
let clock: number;
let svc: ReturnType<typeof createServices>;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** "Now" = 18/11/2026 12:00 VN, +1 ms per read. */
const nowFn = () =>
  new Date(Date.UTC(2026, 10, 18, 5, 0, 0, clock++)).toISOString();

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  clock = 0;
  svc = createServices(db, {
    origin: "web",
    now: nowFn,
    newId: () => uuid(++seq),
  });
});

function expectCode(fn: () => unknown, code: JarsErrorCode, msg?: string) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(JarsError);
    expect((e as JarsError).code).toBe(code);
    if (msg !== undefined) expect((e as JarsError).message).toContain(msg);
    return;
  }
  throw new Error(`expected JarsError ${code}, nothing thrown`);
}

describe("pure rules", () => {
  it("balance effect of every direction × kind", () => {
    expect(loanEntryEffect("lend", "principal", 100)).toBe(-100);
    expect(loanEntryEffect("lend", "repayment", 100)).toBe(100);
    expect(loanEntryEffect("borrow", "principal", 100)).toBe(100);
    expect(loanEntryEffect("borrow", "repayment", 100)).toBe(-100);
    expect(loanEntryEffect("lend", "forgive", 100)).toBe(0);
    expect(loanEntryEffect("borrow", "forgive", 100)).toBe(0);
  });

  it("outstanding = principal − repaid − forgiven; clamped for display", () => {
    const t = loanTotals([
      { kind: "principal", amount: 1000 },
      { kind: "repayment", amount: 300 },
      { kind: "forgive", amount: 200 },
    ]);
    expect(t).toMatchObject({ rawOutstanding: 500, outstanding: 500 });
    const neg = loanTotals([
      { kind: "principal", amount: 100 },
      { kind: "repayment", amount: 300 },
    ]);
    expect(neg).toMatchObject({ rawOutstanding: -200, outstanding: 0 });
  });

  it("status: settled / overdue / due_soon (≤ 3 days, today included) / open", () => {
    const today = "2026-11-18";
    expect(daysBetween(today, "2026-11-20")).toBe(2);
    expect(loanStatus(0, "2026-11-01", today)).toEqual({
      status: "settled",
      daysToDue: null,
    });
    expect(loanStatus(10, null, today)).toEqual({
      status: "open",
      daysToDue: null,
    });
    expect(loanStatus(10, "2026-11-17", today)).toEqual({
      status: "overdue",
      daysToDue: -1,
    });
    expect(loanStatus(10, "2026-11-18", today).status).toBe("due_soon");
    expect(loanStatus(10, "2026-11-21", today)).toEqual({
      status: "due_soon",
      daysToDue: 3,
    });
    expect(loanStatus(10, "2026-11-22", today).status).toBe("open");
  });
});

describe("note detection (PRD-05 §4)", () => {
  it("matches mượn / cho vay ignoring case and diacritics, not muộn/muốn", () => {
    expect(looksLikeLoanNote("Chị A mượn")).toBe(true);
    expect(looksLikeLoanNote("CHI A MUON")).toBe(true);
    expect(looksLikeLoanNote("cho vay Nam")).toBe(true);
    expect(looksLikeLoanNote("Cho Vay Nam")).toBe(true);
    expect(looksLikeLoanNote("đi làm muộn")).toBe(false);
    expect(looksLikeLoanNote("muốn ăn")).toBe(false);
    expect(looksLikeLoanNote(null)).toBe(false);
  });

  it("parses the person and the due date", () => {
    const at = "2026-11-10T09:00:00+07:00";
    expect(parseLoanNote("Chị A mượn, hẹn trả 20/11", at)).toEqual({
      person: "Chị A",
      dueDate: "2026-11-20",
    });
    // due before the transaction date → next year
    expect(parseLoanNote("Nam mượn, hẹn trả 05/11", at).dueDate).toBe(
      "2027-11-05",
    );
    expect(parseLoanNote("Nam mượn hẹn trả 5/12/2026", at).dueDate).toBe(
      "2026-12-05",
    );
    expect(parseLoanNote("Nam mượn hẹn trả 5/12/27", at).dueDate).toBe(
      "2027-12-05",
    );
    expect(parseLoanNote("Nam mượn hẹn trả 31/02", at).dueDate).toBeNull();
    expect(parseLoanNote("cho vay Nam, hẹn trả 20/11", at)).toEqual({
      person: "Nam",
      dueDate: "2026-11-20",
    });
    expect(parseLoanNote("Cho mượn Lan", at).person).toBe("Lan");
    expect(parseLoanNote("mượn", at)).toEqual({ person: null, dueDate: null });
  });
});

describe("loan CRUD", () => {
  const mk = (extra: Record<string, unknown> = {}) =>
    svc.loans.create({
      direction: "lend",
      person: " Chị A ",
      amount: 1_000_000,
      occurredAt: "2026-11-10T09:00:00+07:00",
      note: "mua sách",
      dueDate: "2026-11-20",
      ...extra,
    });

  it("creates the loan with a first principal whose note is null", () => {
    const l = mk();
    expect(l).toMatchObject({
      person: "Chị A",
      note: "mua sách",
      dueDate: "2026-11-20",
      principal: 1_000_000,
      outstanding: 1_000_000,
      status: "due_soon",
      daysToDue: 2,
      entryCount: 1,
      origin: "web",
    });
    expect(l.entries).toHaveLength(1);
    expect(l.entries[0]).toMatchObject({ kind: "principal", note: null });
  });

  it("partial repayments reduce the outstanding; overpay → VALIDATION 'Còn nợ chỉ X'", () => {
    const l = mk();
    const a = svc.loans.addEntry(l.id, {
      kind: "repayment",
      amount: 400_000,
      occurredAt: "2026-11-12T09:00:00+07:00",
    });
    expect(a).toMatchObject({ repaid: 400_000, outstanding: 600_000 });
    expectCode(
      () =>
        svc.loans.addEntry(l.id, {
          kind: "repayment",
          amount: 600_001,
          occurredAt: "2026-11-13T09:00:00+07:00",
        }),
      "VALIDATION",
      "Còn nợ chỉ 600.000",
    );
    const b = svc.loans.addEntry(l.id, {
      kind: "repayment",
      amount: 600_000,
      occurredAt: "2026-11-13T09:00:00+07:00",
    });
    expect(b).toMatchObject({
      outstanding: 0,
      status: "settled",
      daysToDue: null,
    });
    // lend more reopens it
    const c = svc.loans.addEntry(l.id, {
      kind: "principal",
      amount: 50_000,
      occurredAt: "2026-11-14T09:00:00+07:00",
    });
    expect(c).toMatchObject({ outstanding: 50_000, status: "due_soon" });
  });

  it("settle: paid writes the rest as repayment, forgive writes forgive, at 0 → VALIDATION", () => {
    const paid = mk();
    svc.loans.addEntry(paid.id, {
      kind: "repayment",
      amount: 300_000,
      occurredAt: "2026-11-12T09:00:00+07:00",
    });
    const s = svc.loans.settle(paid.id, {
      mode: "paid",
      occurredAt: "2026-11-15T09:00:00+07:00",
    });
    expect(s).toMatchObject({
      outstanding: 0,
      status: "settled",
      repaid: 1_000_000,
    });
    expect(s.entries[0]).toMatchObject({ kind: "repayment", amount: 700_000 });
    expectCode(
      () =>
        svc.loans.settle(paid.id, {
          mode: "forgive",
          occurredAt: "2026-11-15T09:00:00+07:00",
        }),
      "VALIDATION",
    );

    const f = mk({ person: "Lan" });
    const sf = svc.loans.settle(f.id, {
      mode: "forgive",
      occurredAt: "2026-11-15T09:00:00+07:00",
    });
    expect(sf).toMatchObject({
      outstanding: 0,
      forgiven: 1_000_000,
      repaid: 0,
    });
    expect(sf.entries[0]).toMatchObject({ kind: "forgive", amount: 1_000_000 });
  });

  it("update / delete of an entry that makes outstanding negative → VALIDATION, state unchanged", () => {
    const l = mk();
    const r = svc.loans.addEntry(l.id, {
      kind: "repayment",
      amount: 800_000,
      occurredAt: "2026-11-12T09:00:00+07:00",
    });
    const principal = r.entries.find((e) => e.kind === "principal");
    const repayment = r.entries.find((e) => e.kind === "repayment");
    if (!principal || !repayment) throw new Error("entries missing");
    expectCode(
      () => svc.loans.updateEntry(principal.id, { amount: 700_000 }),
      "VALIDATION",
      "Còn nợ chỉ",
    );
    expectCode(() => svc.loans.deleteEntry(principal.id), "VALIDATION");
    expect(svc.loans.get(l.id)).toMatchObject({
      principal: 1_000_000,
      outstanding: 200_000,
    });
    const ok = svc.loans.updateEntry(repayment.id, {
      amount: 100_000,
      occurredAt: "2026-11-13T10:00:00+07:00",
      note: "đợt 1",
    });
    expect(ok).toMatchObject({ repaid: 100_000, outstanding: 900_000 });
    const del = svc.loans.deleteEntry(repayment.id);
    expect(del).toMatchObject({
      repaid: 0,
      outstanding: 1_000_000,
      entryCount: 1,
    });
  });

  it("delete cascades; restore brings back only entries deleted with the loan", () => {
    const l = mk();
    const r = svc.loans.addEntry(l.id, {
      kind: "repayment",
      amount: 100_000,
      occurredAt: "2026-11-12T09:00:00+07:00",
    });
    const early = r.entries.find((e) => e.kind === "repayment");
    if (!early) throw new Error("missing");
    svc.loans.deleteEntry(early.id); // deleted on its own, earlier
    svc.loans.softDelete(l.id);
    expectCode(() => svc.loans.get(l.id), "NOT_FOUND");
    const rows = db.select().from(loanEntries).all();
    expect(rows.every((e) => e.deletedAt !== null)).toBe(true);
    const restored = svc.loans.restore(l.id);
    expect(restored).toMatchObject({ entryCount: 1, outstanding: 1_000_000 });
    expect(restored.deletedAt).toBeNull();
    const stillDeleted = db
      .select()
      .from(loanEntries)
      .where(eq(loanEntries.id, early.id))
      .get();
    expect(stillDeleted?.deletedAt).not.toBeNull();
  });

  it("list: open by due date (no date last), settled last; updateLoan patches fields", () => {
    const none = mk({ person: "A", dueDate: null });
    const late = mk({ person: "B", dueDate: "2026-12-30" });
    const soon = mk({ person: "C", dueDate: "2026-11-19" });
    const done = mk({ person: "D", dueDate: null });
    svc.loans.settle(done.id, {
      mode: "forgive",
      occurredAt: "2026-11-15T09:00:00+07:00",
    });
    expect(svc.loans.list().map((v) => v.person)).toEqual(["C", "B", "A", "D"]);
    const u = svc.loans.update(none.id, {
      person: "Aa",
      dueDate: null,
      note: null,
    });
    expect(u).toMatchObject({ person: "Aa", note: null, dueDate: null });
    expect(svc.loans.update(late.id, { dueDate: "2027-01-01" }).dueDate).toBe(
      "2027-01-01",
    );
    expect(soon.id).toBeDefined();
  });
});

describe("balance with loan entries (PRD-05 §2, PRD-02 §2.1)", () => {
  const NOV1 = "2026-11-01T00:00:00+07:00";

  function seed() {
    const pay = svc.categories.create({ name: "Lương", type: "income" });
    const food = svc.categories.create({ name: "Ăn uống", type: "expense" });
    svc.checkpoints.create({ at: NOV1, amount: 10_000_000 });
    svc.transactions.create({
      occurredAt: "2026-11-02T09:00:00+07:00",
      categoryId: pay.id,
      amount: 5_000_000,
    });
    svc.transactions.create({
      occurredAt: "2026-11-03T09:00:00+07:00",
      categoryId: food.id,
      amount: 200_000,
    });
    // lend 1.000.000 before the mid-month checkpoint, get 300.000 back after it
    const lend = svc.loans.create({
      direction: "lend",
      person: "Nam",
      amount: 1_000_000,
      occurredAt: "2026-11-05T09:00:00+07:00",
    });
    const borrow = svc.loans.create({
      direction: "borrow",
      person: "Lan",
      amount: 700_000,
      occurredAt: "2026-11-06T09:00:00+07:00",
    });
    // checkpoint in the middle of the month
    svc.checkpoints.create({
      at: "2026-11-10T00:00:00+07:00",
      amount: 13_000_000,
    });
    svc.loans.addEntry(lend.id, {
      kind: "repayment",
      amount: 300_000,
      occurredAt: "2026-11-12T09:00:00+07:00",
    });
    svc.loans.addEntry(borrow.id, {
      kind: "repayment",
      amount: 200_000,
      occurredAt: "2026-11-13T09:00:00+07:00",
    });
    svc.loans.settle(lend.id, {
      mode: "forgive",
      occurredAt: "2026-11-14T09:00:00+07:00",
    });
    return { lend, borrow, pay, food };
  }

  it("getBalance counts entries after the last checkpoint only; before it they are inside the checkpoint", () => {
    seed();
    // checkpoint 13.000.000 + 300.000 − 200.000 (forgive 0)
    expect(svc.checkpoints.balance().balance).toBe(13_100_000);
    // at 11/11 the checkpoint is the latest and nothing after it
    expect(svc.checkpoints.balance("2026-11-11T00:00:00+07:00").balance).toBe(
      13_000_000,
    );
    // before the mid checkpoint: 10.000.000 + 5.000.000 − 200.000 − 1.000.000 + 700.000
    expect(svc.checkpoints.balance("2026-11-09T00:00:00+07:00").balance).toBe(
      14_500_000,
    );
  });

  it("opening + income − expense + adjustments + loanNet = closing, with a checkpoint mid-month", () => {
    seed();
    const t = svc.transactions.monthSummary("2026-11");
    const b = svc.checkpoints.monthBalances("2026-11");
    const loanNet = svc.loans.monthNet("2026-11");
    // 0 − 1.000.000 + 300.000 + 700.000 − 200.000
    expect(loanNet).toBe(-200_000);
    expect(t).toMatchObject({ income: 5_000_000, expense: 200_000 });
    // first checkpoint is at 00:00 on day 1 → no opening; use December's opening = closing
    expect(b.opening).toBeNull();
    expect(b.adjustments).toBe(13_000_000 - 14_500_000);
    const dec = svc.checkpoints.monthBalances("2026-12");
    expect(dec.opening).toBe(13_100_000);
    // equality with a non-null opening: use a second month
    const food = svc.categories.create({ name: "Đi lại", type: "expense" });
    svc.transactions.create({
      occurredAt: "2026-12-05T09:00:00+07:00",
      categoryId: food.id,
      amount: 100_000,
    });
    svc.loans.create({
      direction: "lend",
      person: "Hà",
      amount: 400_000,
      occurredAt: "2026-12-06T09:00:00+07:00",
    });
    svc.checkpoints.create({
      at: "2026-12-10T00:00:00+07:00",
      amount: 12_000_000,
    });
    svc.loans.create({
      direction: "borrow",
      person: "Tú",
      amount: 50_000,
      occurredAt: "2026-12-11T09:00:00+07:00",
    });
    const s = svc.transactions.monthSummary("2026-12");
    const mb = svc.checkpoints.monthBalances("2026-12");
    const ln = svc.loans.monthNet("2026-12");
    expect(ln).toBe(-350_000);
    if (mb.opening === null || mb.closing === null) throw new Error("null");
    expect(mb.opening + s.income - s.expense + mb.adjustments + ln).toBe(
      mb.closing,
    );
    expect(mb.closing).toBe(12_050_000);
  });

  it("deleted loans and deleted entries stop counting", () => {
    const { lend } = seed();
    svc.loans.softDelete(lend.id);
    expect(svc.checkpoints.balance().balance).toBe(13_000_000 - 200_000);
    expect(svc.loans.monthNet("2026-11")).toBe(700_000 - 200_000);
  });

  it("income / expense, stats and search do not change with entries", async () => {
    const food = svc.categories.create({ name: "Ăn uống", type: "expense" });
    svc.transactions.create({
      occurredAt: "2026-11-03T09:00:00+07:00",
      categoryId: food.id,
      amount: 200_000,
      note: "phở",
    });
    const service = new LocalDataService(db, {
      origin: "web",
      now: nowFn,
      newId: () => uuid(++seq),
    });
    const before = {
      month: await service.getMonthSummary("2026-11"),
      stats: await service.getStats({ period: "month", anchor: "2026-11-15" }),
      search: await service.searchTransactions({ text: "nam" }),
      list: await service.listTransactions({ month: "2026-11" }),
    };
    await service.createLoan({
      direction: "lend",
      person: "Nam",
      amount: 900_000,
      occurredAt: "2026-11-05T09:00:00+07:00",
      note: "nam mượn",
    });
    const after = {
      month: await service.getMonthSummary("2026-11"),
      stats: await service.getStats({ period: "month", anchor: "2026-11-15" }),
      search: await service.searchTransactions({ text: "nam" }),
      list: await service.listTransactions({ month: "2026-11" }),
    };
    expect(after.month.income).toBe(before.month.income);
    expect(after.month.expense).toBe(before.month.expense);
    expect(after.month.balance).toBe(before.month.balance);
    expect(after.month.loanNet).toBe(-900_000);
    expect(before.month.loanNet).toBe(0);
    expect(after.stats).toEqual(before.stats);
    expect(after.search).toEqual(before.search);
    expect(after.list).toEqual(before.list);
    const entries = await service.listLoanEntries({ month: "2026-11" });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      balanceEffect: -900_000,
      loan: { person: "Nam", direction: "lend" },
    });
    expect(await service.listLoanEntries({ month: "2026-10" })).toEqual([]);
  });
});

describe("convert old expenses to loans (PRD-05 §1, §4)", () => {
  function seedBaThao() {
    const dot = svc.categories.create({ name: "Đột xuất", type: "expense" });
    const pay = svc.categories.create({ name: "Lương", type: "income" });
    const mk = (occurredAt: string, amount: number, note: string | null) =>
      svc.transactions.create({ occurredAt, categoryId: dot.id, amount, note });
    const txs = [
      mk("2024-03-17T10:00:00+07:00", 100_000, "Chị A mượn"),
      mk("2024-04-02T10:00:00+07:00", 120_000, "chị A mượn"),
      mk("2024-04-25T10:00:00+07:00", 200_000, "Chị A mượn"),
      mk("2025-05-10T10:00:00+07:00", 500_000, "Chị A mượn"),
      mk("2026-11-10T10:00:00+07:00", 5_000_000, "Chị A mượn, hẹn trả 20/11"),
    ];
    // noise
    mk("2026-11-11T10:00:00+07:00", 50_000, "đi làm muộn");
    mk("2026-11-12T10:00:00+07:00", 70_000, null);
    svc.transactions.create({
      occurredAt: "2026-11-12T10:00:00+07:00",
      categoryId: pay.id,
      amount: 1,
      note: "mượn (thu)",
    });
    svc.checkpoints.create({
      at: "2026-11-01T00:00:00+07:00",
      amount: 100_000_000,
    });
    return txs;
  }

  it("finds only live expenses whose note says mượn / cho vay", () => {
    seedBaThao();
    const found = svc.loans.findLoanLike();
    expect(found).toHaveLength(5);
    expect(found[0]?.transaction.amount).toBe(5_000_000);
    expect(found[0]).toMatchObject({
      person: "Chị A",
      dueDate: "2026-11-20",
    });
    expect(found.every((f) => f.transaction.category.type === "expense")).toBe(
      true,
    );
  });

  it("turns the 5 'Chị A mượn' expenses into one lend of 5.920.000 due 2026-11-20; balance unchanged", () => {
    const txs = seedBaThao();
    const balanceBefore = svc.checkpoints.balance().balance;
    const monthBefore = svc.transactions.monthSummary("2026-11");
    const found = svc.loans.findLoanLike();
    const result = svc.loans.convert({
      items: found.map((f) => ({
        transactionId: f.transaction.id,
        person: f.person ?? "?",
        dueDate: f.dueDate,
      })),
    });
    expect(result.transactionIds).toHaveLength(5);
    expect(result.entryIds).toHaveLength(5);
    expect(result.createdLoanIds).toHaveLength(1);
    const all = svc.loans.list();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      direction: "lend",
      person: "Chị A",
      principal: 5_920_000,
      outstanding: 5_920_000,
      dueDate: "2026-11-20",
      entryCount: 5,
      firstAt: "2024-03-17T10:00:00+07:00",
      lastAt: "2026-11-10T10:00:00+07:00",
    });
    const entries = svc.loans.get(result.createdLoanIds[0] ?? "").entries;
    expect(entries.map((e) => e.amount)).toEqual([
      5_000_000, 500_000, 200_000, 120_000, 100_000,
    ]);
    expect(entries.every((e) => e.kind === "principal")).toBe(true);
    // originals soft-deleted, not hard-deleted
    for (const t of txs) {
      const row = db
        .select()
        .from(transactions)
        .where(eq(transactions.id, t.id))
        .get();
      expect(row?.deletedAt).not.toBeNull();
    }
    // Chi tháng 11 giảm 5.000.000; Số dư hiện tại không đổi (the checkpoint is
    // before the Nov expense and the loan entry has the same time and amount)
    const monthAfter = svc.transactions.monthSummary("2026-11");
    expect(monthBefore.expense - monthAfter.expense).toBe(5_000_000);
    expect(svc.checkpoints.balance().balance).toBe(balanceBefore);
    expect(svc.loans.findLoanLike()).toEqual([]);
  });

  it("merges into an existing open lend loan of the same person (accent/case-insensitive) and leaves its due date", () => {
    const [t1] = seedBaThao();
    const existing = svc.loans.create({
      direction: "lend",
      person: "CHỊ A",
      amount: 1_000,
      occurredAt: "2026-01-01T10:00:00+07:00",
      dueDate: "2026-12-31",
    });
    const result = svc.loans.convert({
      items: [
        {
          transactionId: t1?.id ?? "",
          person: "chị a",
          dueDate: "2026-11-20",
        },
      ],
    });
    expect(result.createdLoanIds).toEqual([]);
    const l = svc.loans.get(existing.id);
    expect(l).toMatchObject({
      principal: 101_000,
      dueDate: "2026-12-31",
      entryCount: 2,
    });
    // a settled loan or a borrow loan is not reused
    svc.loans.settle(existing.id, {
      mode: "forgive",
      occurredAt: "2026-11-15T09:00:00+07:00",
    });
    const t2 = svc.loans.findLoanLike()[0];
    const r2 = svc.loans.convert({
      items: [
        {
          transactionId: t2?.transaction.id ?? "",
          person: "Chị A",
          dueDate: null,
        },
      ],
    });
    expect(r2.createdLoanIds).toHaveLength(1);
  });

  it("undo restores the expenses and soft-deletes the entries and created loans", () => {
    seedBaThao();
    const balanceBefore = svc.checkpoints.balance().balance;
    const expenseBefore = svc.transactions.monthSummary("2026-11").expense;
    const found = svc.loans.findLoanLike();
    const result = svc.loans.convert({
      items: found.map((f) => ({
        transactionId: f.transaction.id,
        person: "Chị A",
        dueDate: f.dueDate,
      })),
    });
    svc.loans.undoConversion(result);
    expect(svc.loans.list()).toEqual([]);
    expect(svc.loans.findLoanLike()).toHaveLength(5);
    expect(svc.transactions.monthSummary("2026-11").expense).toBe(
      expenseBefore,
    );
    expect(svc.checkpoints.balance().balance).toBe(balanceBefore);
    expect(
      db
        .select()
        .from(loans)
        .all()
        .every((l) => l.deletedAt !== null),
    ).toBe(true);
    expect(
      db
        .select()
        .from(loanEntries)
        .all()
        .every((e) => e.deletedAt !== null),
    ).toBe(true);
  });

  it("is atomic: a bad item rolls everything back", () => {
    seedBaThao();
    const [first] = svc.loans.findLoanLike();
    expectCode(
      () =>
        svc.loans.convert({
          items: [
            { transactionId: first?.transaction.id ?? "", person: "X" },
            { transactionId: uuid(9999), person: "X" },
          ],
        }),
      "NOT_FOUND",
    );
    expect(svc.loans.list()).toEqual([]);
    expect(svc.loans.findLoanLike()).toHaveLength(5);
    // income transactions cannot be converted
    const income = svc.transactions
      .listByMonth("2026-11")
      .find((t) => t.category.type === "income");
    expectCode(
      () =>
        svc.loans.convert({
          items: [{ transactionId: income?.id ?? "", person: "X" }],
        }),
      "VALIDATION",
    );
  });

  it("undo refuses when a reused loan would end up overpaid", () => {
    const [t1] = seedBaThao();
    const existing = svc.loans.create({
      direction: "lend",
      person: "Chị A",
      amount: 1_000,
      occurredAt: "2026-01-01T10:00:00+07:00",
    });
    const result = svc.loans.convert({
      items: [{ transactionId: t1?.id ?? "", person: "Chị A" }],
    });
    svc.loans.addEntry(existing.id, {
      kind: "repayment",
      amount: 101_000,
      occurredAt: "2026-11-16T10:00:00+07:00",
    });
    expectCode(() => svc.loans.undoConversion(result), "VALIDATION");
    expect(svc.loans.get(existing.id).outstanding).toBe(0);
    expect(svc.transactions.listByMonth("2024-03")).toEqual([]);
  });
});

describe("restore after deletes in the same millisecond", () => {
  it("keeps an entry deleted on its own deleted when the loan is restored", () => {
    // Frozen clock: the entry delete and the loan delete share one instant.
    const frozen = createServices(db, {
      origin: "web",
      now: () => "2026-11-18T05:00:00.000Z",
      newId: () => uuid(++seq),
    });
    const loan = frozen.loans.create({
      direction: "lend",
      person: "Chị A",
      amount: 1_000_000,
      occurredAt: "2026-11-01T09:00:00+07:00",
    });
    const repaid = frozen.loans.addEntry(loan.id, {
      kind: "repayment",
      amount: 400_000,
      occurredAt: "2026-11-10T09:00:00+07:00",
    });
    const repayId = repaid.entries.find((e) => e.kind === "repayment")?.id;
    expect(repayId).toBeDefined();
    frozen.loans.deleteEntry(repayId ?? "");
    frozen.loans.softDelete(loan.id);

    const back = frozen.loans.restore(loan.id);
    expect(back.entries.map((e) => e.kind)).toEqual(["principal"]);
    expect(back.outstanding).toBe(1_000_000);
  });
});
