import * as schema from "@jars/db";
import { assetPrices, investmentEntries } from "@jars/db";
import { migrationsFolder } from "@jars/db/node";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { JarsDb } from "../db";
import { JarsError, type JarsErrorCode } from "../domain/errors";
import { assetPriceId } from "../domain/ids";
import { LocalDataService } from "../local-data-service";
import { createServices } from "./index";

let db: JarsDb;
let seq: number;
let clock: number;
/** Base "now" (ms since epoch); every read adds 1 ms. */
let base: number;
let svc: ReturnType<typeof createServices>;

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** "Now" = 03/12/2026 12:00 VN unless moved with `setNow`. */
const nowFn = () => new Date(base + clock++).toISOString();
const setNow = (iso: string) => {
  base = Date.parse(iso);
  clock = 0;
};

beforeEach(() => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const d = drizzle(sqlite, { schema });
  migrate(d, { migrationsFolder });
  db = d;
  seq = 0;
  setNow("2026-12-03T05:00:00.000Z");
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

const at = (day: number, hh = 9) =>
  `2026-12-${String(day).padStart(2, "0")}T${String(hh).padStart(2, "0")}:00:00+07:00`;

function ringPhuQuy() {
  return svc.investments.create({ product: "ring" });
}

function price(
  provider: "phuquy" | "pnj" | "btmc",
  product: "ring" | "sjc",
  date: string,
  buy: number,
  fetchedAt = `${date}T10:00:00+07:00`,
) {
  return svc.investments.upsertPrice({
    provider,
    product,
    date,
    buy,
    sell: buy + 300_000,
    fetchedAt,
  });
}

describe("positions: create / update / delete / restore", () => {
  it("creates with defaults (gold, Phú Quý, name from product + shop, next sort order)", () => {
    const a = ringPhuQuy();
    expect(a).toMatchObject({
      asset: "gold",
      product: "ring",
      provider: "phuquy",
      name: "Nhẫn tròn 999.9 · Phú Quý",
      sortOrder: 0,
      heldMilli: 0,
      cost: 0,
      noPrice: true,
      value: 0,
      unrealizedPnl: null,
      entries: [],
      origin: "web",
    });
    const b = svc.investments.create({
      product: "sjc",
      provider: "pnj",
      name: "  SJC ở PNJ ",
    });
    expect(b).toMatchObject({ name: "SJC ở PNJ", sortOrder: 1 });
    expect(svc.investments.list().map((x) => x.id)).toEqual([a.id, b.id]);
  });

  it("one live position per product + shop", () => {
    const a = ringPhuQuy();
    expectCode(() => ringPhuQuy(), "VALIDATION", "Đã có vị thế");
    // other shop / product is fine
    svc.investments.create({ product: "ring", provider: "btmc" });
    svc.investments.create({ product: "sjc" });
    // after delete, a new one may be created; restoring the old one then clashes
    svc.investments.softDelete(a.id);
    const again = ringPhuQuy();
    expectCode(() => svc.investments.restore(a.id), "VALIDATION");
    svc.investments.softDelete(again.id);
    expect(svc.investments.restore(a.id).id).toBe(a.id);
  });

  it("rejects bad input (zod → VALIDATION)", () => {
    expectCode(() => svc.investments.create({ product: "bar" }), "VALIDATION");
    expectCode(
      () => svc.investments.create({ product: "ring", provider: "doji" }),
      "VALIDATION",
    );
    expectCode(
      () => svc.investments.create({ product: "ring", asset: "stock" }),
      "VALIDATION",
    );
  });

  it("update renames / notes; product and shop stay", () => {
    const a = ringPhuQuy();
    const u = svc.investments.update(a.id, {
      name: "Vàng cưới",
      note: "cho con",
      provider: "pnj",
    });
    expect(u).toMatchObject({
      name: "Vàng cưới",
      note: "cho con",
      provider: "phuquy",
    });
    expectCode(() => svc.investments.update(uuid(999), {}), "NOT_FOUND");
  });

  it("delete hides the position and its entries; restore brings back only those deleted with it", () => {
    const a = ringPhuQuy();
    svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_000_000,
      occurredAt: at(1),
    });
    const d = svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_100_000,
      occurredAt: at(2),
    });
    const second = d.entries[0];
    if (!second) throw new Error("no entry");
    svc.investments.deleteEntry(second.id); // deleted on its own earlier
    svc.investments.softDelete(a.id);
    expect(svc.investments.list()).toEqual([]);
    expectCode(() => svc.investments.get(a.id), "NOT_FOUND");
    expect(svc.checkpoints.balance().balance).toBeNull();
    const r = svc.investments.restore(a.id);
    expect(r.entries).toHaveLength(1);
    expect(r.heldMilli).toBe(1_000);
    // never hard-deleted
    expect(db.select().from(investmentEntries).all()).toHaveLength(2);
  });
});

describe("entries: held quantity never negative (PRD-06 §8 #1, #2)", () => {
  it("keeps gold average per chỉ and exposes silver average per lượng", () => {
    const gold = ringPhuQuy();
    const goldView = svc.investments.addEntry(gold.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_500_000,
      occurredAt: at(1),
    });
    expect(goldView).toMatchObject({
      avgCostPerChi: 8_500_000,
      avgCostPerUnit: 8_500_000,
    });

    const silver = svc.investments.create({
      asset: "silver",
      product: "silver_1l",
      provider: "ancarat",
    });
    const silverView = svc.investments.addEntry(silver.id, {
      kind: "buy",
      qtyMilli: 10_000,
      amount: 15_000_000,
      occurredAt: at(1),
    });
    expect(silverView).toMatchObject({
      avgCostPerChi: 1_500_000,
      avgCostPerUnit: 15_000_000,
    });
  });

  it("weighted-average cost through buys, a partial sell, a full sell and a re-buy", () => {
    const a = ringPhuQuy();
    const add = (
      kind: "buy" | "sell",
      qtyMilli: number,
      amount: number,
      day: number,
    ) =>
      svc.investments.addEntry(a.id, {
        kind,
        qtyMilli,
        amount,
        occurredAt: at(day),
      });
    add("buy", 2_000, 16_600_000, 1);
    let d = add("buy", 1_000, 8_500_000, 2);
    expect(d).toMatchObject({
      heldMilli: 3_000,
      cost: 25_100_000,
      avgCostPerChi: 8_366_667,
      totalBought: 25_100_000,
      investNet: -25_100_000,
    });
    d = add("sell", 1_000, 9_000_000, 3);
    expect(d).toMatchObject({
      heldMilli: 2_000,
      cost: 16_733_333,
      realizedPnl: 633_333,
    });
    d = add("sell", 2_000, 17_000_000, 4);
    expect(d).toMatchObject({
      heldMilli: 0,
      cost: 0,
      avgCostPerChi: null,
      realizedPnl: 633_333 + 266_667,
      investNet: 26_000_000 - 25_100_000,
    });
    d = add("buy", 500, 4_300_000, 5);
    expect(d).toMatchObject({ heldMilli: 500, cost: 4_300_000 });
    expect(d.entries.map((e) => e.occurredAt)).toEqual([
      at(5),
      at(4),
      at(3),
      at(2),
      at(1),
    ]);
    expect(d).toMatchObject({ entryCount: 5, firstAt: at(1), lastAt: at(5) });
  });

  it("blocks a sell above what is held, also a back-dated one", () => {
    const a = ringPhuQuy();
    svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_000_000,
      occurredAt: at(2),
    });
    expectCode(
      () =>
        svc.investments.addEntry(a.id, {
          kind: "sell",
          qtyMilli: 1_500,
          amount: 1,
          occurredAt: at(3),
        }),
      "VALIDATION",
      "Bán quá số đang giữ",
    );
    // before the buy: nothing was held then
    expectCode(
      () =>
        svc.investments.addEntry(a.id, {
          kind: "sell",
          qtyMilli: 500,
          amount: 1,
          occurredAt: at(1),
        }),
      "VALIDATION",
    );
    // rolled back: still only the buy
    expect(svc.investments.get(a.id).entries).toHaveLength(1);
  });

  it("edit / delete of an old buy that leaves a later sell uncovered is blocked; restore of a sell too", () => {
    const a = ringPhuQuy();
    const buy1 = svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_000_000,
      occurredAt: at(1),
    }).entries[0];
    svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_200_000,
      occurredAt: at(4),
    });
    const sell = svc.investments
      .addEntry(a.id, {
        kind: "sell",
        qtyMilli: 1_000,
        amount: 8_500_000,
        occurredAt: at(2),
      })
      .entries.find((e) => e.kind === "sell");
    if (!buy1 || !sell) throw new Error("setup");

    // total held stays ≥ 0 at the end, but on 02/12 it would be −0,5 chỉ
    expectCode(
      () => svc.investments.updateEntry(buy1.id, { qtyMilli: 500 }),
      "VALIDATION",
    );
    expectCode(() => svc.investments.deleteEntry(buy1.id), "VALIDATION");
    expectCode(
      () => svc.investments.updateEntry(buy1.id, { occurredAt: at(3) }),
      "VALIDATION",
    );
    // a harmless edit recomputes the average
    const d = svc.investments.updateEntry(buy1.id, { amount: 7_800_000 });
    expect(d.cost).toBe(8_200_000);
    expect(d.realizedPnl).toBe(8_500_000 - 7_800_000);

    // delete the sell, then the first buy, then restoring the sell fails
    svc.investments.deleteEntry(sell.id);
    svc.investments.deleteEntry(buy1.id);
    expectCode(() => svc.investments.restoreEntry(sell.id), "VALIDATION");
    svc.investments.restoreEntry(buy1.id);
    expect(svc.investments.restoreEntry(sell.id).heldMilli).toBe(1_000);
  });

  it("kind cannot change; unknown ids → NOT_FOUND; entries of a deleted position → NOT_FOUND", () => {
    const a = ringPhuQuy();
    const e = svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_000_000,
      occurredAt: at(1),
    }).entries[0];
    if (!e) throw new Error("setup");
    const u = svc.investments.updateEntry(e.id, {
      kind: "sell",
      note: "hoá đơn 123",
    } as never);
    expect(u.entries[0]).toMatchObject({ kind: "buy", note: "hoá đơn 123" });
    expectCode(() => svc.investments.deleteEntry(uuid(999)), "NOT_FOUND");
    expectCode(
      () =>
        svc.investments.addEntry(uuid(999), {
          kind: "buy",
          qtyMilli: 1,
          amount: 1,
          occurredAt: at(1),
        }),
      "NOT_FOUND",
    );
    svc.investments.softDelete(a.id);
    expectCode(() => svc.investments.updateEntry(e.id, {}), "NOT_FOUND");
  });

  it("zod: qty and amount must be integers > 0", () => {
    const a = ringPhuQuy();
    for (const bad of [
      { qtyMilli: 0, amount: 1 },
      { qtyMilli: 1.5, amount: 1 },
      { qtyMilli: 1_000, amount: 0 },
      { qtyMilli: 1_000, amount: 10.5 },
    ]) {
      expectCode(
        () =>
          svc.investments.addEntry(a.id, {
            kind: "buy",
            occurredAt: at(1),
            ...bad,
          }),
        "VALIDATION",
      );
    }
  });
});

describe("asset prices: deterministic id, overwritten within the day", () => {
  it("id = assetPriceId(provider, product, date); a newer fetch overwrites, an older one is ignored", () => {
    const p1 = price("phuquy", "ring", "2026-12-02", 8_200_000, at(2, 9));
    expect(p1.id).toBe(assetPriceId("phuquy", "ring", "2026-12-02"));
    const p2 = price("phuquy", "ring", "2026-12-02", 8_250_000, at(2, 17));
    expect(p2).toMatchObject({ id: p1.id, buy: 8_250_000 });
    const stale = price("phuquy", "ring", "2026-12-02", 1_000_000, at(2, 10));
    expect(stale).toMatchObject({ id: p1.id, buy: 8_250_000 });
    expect(db.select().from(assetPrices).all()).toHaveLength(1);
    // the same fetch again writes nothing
    const before = p2.updatedAt;
    expect(
      price("phuquy", "ring", "2026-12-02", 8_250_000, at(2, 17)).updatedAt,
    ).toBe(before);
    // another day / shop / product = another row
    price("phuquy", "ring", "2026-12-03", 8_300_000);
    price("pnj", "ring", "2026-12-02", 8_000_000);
    price("phuquy", "sjc", "2026-12-02", 9_000_000);
    expect(db.select().from(assetPrices).all()).toHaveLength(4);
  });

  it("a soft-deleted price row is revived by the next fetch", () => {
    const p = price("phuquy", "ring", "2026-12-02", 8_200_000);
    db.update(assetPrices)
      .set({ deletedAt: "2026-12-02T12:00:00.000Z" })
      .where(eq(assetPrices.id, p.id))
      .run();
    const r = price("phuquy", "ring", "2026-12-02", 8_100_000, at(2, 9));
    expect(r).toMatchObject({ deletedAt: null, buy: 8_100_000 });
  });

  it("validates input: buy ≤ sell, integer VND, real date", () => {
    const ok = {
      provider: "phuquy",
      product: "ring",
      date: "2026-12-02",
      buy: 8_000_000,
      sell: 8_300_000,
      fetchedAt: at(2),
    };
    expect(() => svc.investments.upsertPrice(ok)).not.toThrow();
    for (const bad of [
      { buy: 8_400_000 },
      { buy: 8_000_000.5 },
      { date: "2026-02-30" },
      { provider: "sjc" },
    ]) {
      expectCode(
        () => svc.investments.upsertPrice({ ...ok, ...bad }),
        "VALIDATION",
      );
    }
  });

  it("listPrices filters by shop, product and date range, oldest first", () => {
    price("phuquy", "ring", "2026-12-03", 3);
    price("phuquy", "ring", "2026-12-01", 1);
    price("phuquy", "ring", "2026-12-02", 2);
    price("pnj", "ring", "2026-12-02", 9);
    expect(
      svc.investments
        .listPrices({ provider: "phuquy", from: "2026-12-02" })
        .map((p) => p.buy),
    ).toEqual([2, 3]);
    expect(
      svc.investments.listPrices({ to: "2026-12-02" }).map((p) => p.buy),
    ).toEqual([1, 2, 9]);
    expectCode(
      () => svc.investments.listPrices({ from: "02/12/2026" }),
      "VALIDATION",
    );
  });
});

describe("valuation (PRD-06 §3, §8 #3, #4)", () => {
  it("values with the latest buy price of ITS shop + product only", () => {
    const a = ringPhuQuy();
    svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 2_000,
      amount: 16_600_000,
      occurredAt: at(1),
    });
    // other shops / products must never be used
    price("pnj", "ring", "2026-12-03", 9_999_000);
    price("phuquy", "sjc", "2026-12-03", 9_999_000);
    let v = svc.investments.get(a.id);
    expect(v).toMatchObject({
      noPrice: true,
      price: null,
      value: 16_600_000,
      unrealizedPnl: null,
      unrealizedPct: null,
      todayChange: null,
    });

    price("phuquy", "ring", "2026-12-02", 8_000_000, "2026-12-02T10:00:00Z");
    price("phuquy", "ring", "2026-12-03", 8_100_000, "2026-12-03T04:00:00Z");
    v = svc.investments.get(a.id);
    expect(v).toMatchObject({
      noPrice: false,
      price: {
        date: "2026-12-03",
        buy: 8_100_000,
        sell: 8_400_000,
        stale: false,
      },
      value: 16_200_000,
      unrealizedPnl: -400_000,
      todayChange: 200_000,
    });
    expect(v.unrealizedPct).toBeCloseTo((-400_000 / 16_600_000) * 100, 10);
  });

  it("flags a price older than 24 h as stale and keeps using it", () => {
    const a = ringPhuQuy();
    svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_000_000,
      occurredAt: at(1),
    });
    price("phuquy", "ring", "2026-11-29", 8_100_000, "2026-11-29T03:15:00Z");
    const v = svc.investments.get(a.id);
    expect(v.price).toMatchObject({ date: "2026-11-29", stale: true });
    expect(v.value).toBe(8_100_000);
    // no price yesterday or today: today = yesterday's carried price → 0
    expect(v.todayChange).toBe(0);
  });

  it("overview: Tổng tài sản = cash + Σ values; totals; noPrice positions count at cost", () => {
    svc.checkpoints.create({ at: at(1, 0), amount: 50_000_000 });
    const a = ringPhuQuy();
    const b = svc.investments.create({ product: "sjc", provider: "btmc" });
    svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 2_000,
      amount: 16_600_000,
      occurredAt: at(1, 10),
    });
    svc.investments.addEntry(b.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 9_000_000,
      occurredAt: at(2, 10),
    });
    price("phuquy", "ring", "2026-12-02", 8_000_000);
    price("phuquy", "ring", "2026-12-03", 8_100_000);
    const o = svc.investments.overview();
    expect(o).toMatchObject({
      today: "2026-12-03",
      cash: 50_000_000 - 16_600_000 - 9_000_000,
      investValue: 16_200_000 + 9_000_000,
      cost: 25_600_000,
      unrealizedPnl: -400_000,
      realizedPnl: 0,
      totalAssets: 24_400_000 + 25_200_000,
      todayChange: 200_000,
    });
    expect(o.positions.map((p) => [p.id, p.noPrice])).toEqual([
      [a.id, false],
      [b.id, true],
    ]);
  });

  it("overview without checkpoint: cash and total null, empty: no today change", () => {
    const o = svc.investments.overview();
    expect(o).toMatchObject({
      cash: null,
      totalAssets: null,
      investValue: 0,
      unrealizedPnl: null,
      todayChange: null,
      positions: [],
    });
  });
});

describe("investNet in the cash balance (PRD-06 §4)", () => {
  it("buy lowers getBalance, sell raises it; MonthSummary.investNet; not in income / expense / stats", async () => {
    const ds = new LocalDataService(db, {
      origin: "web",
      now: nowFn,
      newId: () => uuid(++seq),
    });
    await ds.createCheckpoint({
      at: "2026-11-01T00:00:00+07:00",
      amount: 30_000_000,
    });
    const a = await ds.createInvestment({ product: "ring" });
    await ds.addInvestmentEntry(a.id, {
      kind: "buy",
      qtyMilli: 2_000,
      amount: 16_600_000,
      occurredAt: "2026-11-20T10:00:00+07:00",
    });
    await ds.addInvestmentEntry(a.id, {
      kind: "sell",
      qtyMilli: 500,
      amount: 4_200_000,
      occurredAt: at(2),
    });
    expect((await ds.getBalance()).balance).toBe(
      30_000_000 - 16_600_000 + 4_200_000,
    );
    expect((await ds.getBalance("2026-11-20T09:59:00+07:00")).balance).toBe(
      30_000_000,
    );

    const nov = await ds.getMonthSummary("2026-11");
    expect(nov).toMatchObject({
      income: 0,
      expense: 0,
      investNet: -16_600_000,
      loanNet: 0,
      opening: null,
    });
    const dec = await ds.getMonthSummary("2026-12");
    expect(dec).toMatchObject({
      income: 0,
      expense: 0,
      investNet: 4_200_000,
      opening: 13_400_000,
      closing: 17_600_000,
    });
    // opening + income − expense + adjustments + loanNet + investNet = closing
    expect(
      (dec.opening ?? 0) +
        dec.income -
        dec.expense +
        dec.adjustments +
        dec.loanNet +
        dec.investNet,
    ).toBe(dec.closing);
    const stats = await ds.getStats({ period: "month", anchor: "2026-11-20" });
    expect(stats).toMatchObject({ totals: { income: 0, expense: 0 } });

    const items = await ds.listInvestmentEntries({ month: "2026-11" });
    expect(items).toEqual([
      expect.objectContaining({
        kind: "buy",
        balanceEffect: -16_600_000,
        investment: {
          name: "Nhẫn tròn 999.9 · Phú Quý",
          product: "ring",
          provider: "phuquy",
        },
      }),
    ]);

    // deleting the position gives the money back to the balance
    await ds.deleteInvestment(a.id);
    expect((await ds.getBalance()).balance).toBe(30_000_000);
    expect((await ds.getMonthSummary("2026-11")).investNet).toBe(0);
  });
});

describe("series (PRD-06 §6 chart)", () => {
  it("cash + gold per day, carried prices, cost before the first price", () => {
    svc.checkpoints.create({
      at: "2026-11-28T00:00:00+07:00",
      amount: 20_000_000,
    });
    const a = ringPhuQuy();
    svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 8_000_000,
      occurredAt: "2026-11-30T10:00:00+07:00",
    });
    price("phuquy", "ring", "2026-12-02", 8_100_000);
    const cafe = svc.categories.create({ name: "Cafe", type: "expense" });
    svc.transactions.create({
      categoryId: cafe.id,
      amount: 50_000,
      occurredAt: at(1, 8),
    });
    const s = svc.investments.series("1m");
    expect(s).toMatchObject({
      range: "1m",
      from: "2026-11-03",
      to: "2026-12-03",
    });
    expect(s.points).toHaveLength(31);
    const byDay = new Map(s.points.map((p) => [p.date, p]));
    expect(byDay.get("2026-11-27")).toEqual({
      date: "2026-11-27",
      cash: null,
      invest: 0,
      goldValue: 0,
      silverValue: 0,
      total: null,
    });
    expect(byDay.get("2026-11-29")).toMatchObject({
      cash: 20_000_000,
      invest: 0,
      total: 20_000_000,
    });
    // bought on 30/11, no price yet → at cost: total unchanged
    expect(byDay.get("2026-11-30")).toMatchObject({
      cash: 12_000_000,
      invest: 8_000_000,
      total: 20_000_000,
    });
    expect(byDay.get("2026-12-01")).toMatchObject({
      cash: 11_950_000,
      invest: 8_000_000,
    });
    expect(byDay.get("2026-12-02")).toMatchObject({ invest: 8_100_000 });
    expect(byDay.get("2026-12-03")).toMatchObject({
      cash: 11_950_000,
      invest: 8_100_000,
      total: 20_050_000,
    });
    // last point = overview
    const o = svc.investments.overview();
    expect(s.points.at(-1)?.total).toBe(o.totalAssets);
  });

  it("ranges: 3m / 1y by calendar months, all from the first checkpoint or entry", () => {
    expect(svc.investments.series("3m").from).toBe("2026-09-03");
    expect(svc.investments.series("1y").from).toBe("2025-12-03");
    expect(svc.investments.series("all")).toMatchObject({
      from: "2026-12-03",
      to: "2026-12-03",
    });
    svc.checkpoints.create({ at: "2026-10-05T08:00:00+07:00", amount: 1 });
    const a = ringPhuQuy();
    svc.investments.addEntry(a.id, {
      kind: "buy",
      qtyMilli: 1,
      amount: 1,
      occurredAt: "2026-10-01T23:00:00+07:00",
    });
    expect(svc.investments.series("all").from).toBe("2026-10-01");
    expectCode(() => svc.investments.series("2w"), "VALIDATION");
  });
});
