/**
 * The three investment tabs end to end (ADR 21, I-02): two devices (real
 * migrations, real services, real runner) through one in-memory fake Sheet.
 */
import { describe, expect, it } from "vitest";
import { assetPriceId } from "../domain/ids";
import { createFakeSheets } from "../sheets/fake-sheets";
import {
  ASSET_PRICES_TAB,
  INVESTMENT_ENTRIES_TAB,
  INVESTMENTS_TAB,
  TAB_ASSET_PRICES,
  TAB_INVESTMENT_ENTRIES,
  TAB_INVESTMENTS,
} from "../sheets/specs";
import {
  type Dev,
  dump,
  expectConverged,
  lwwSheetRecords,
  makeClock,
  makeDev,
  quiet,
} from "./test-support/harness";

async function runAll(...devs: Dev[]): Promise<void> {
  for (const d of devs) {
    const r = await d.runner.run();
    expect(r.ok, `${d.name}: ${r.error ?? ""}`).toBe(true);
  }
}

const price = (d: Dev, date: string, buy: number, fetchedAt: string) =>
  d.svc.investments.upsertPrice({
    provider: "phuquy",
    product: "ring",
    date,
    buy,
    sell: buy + 300_000,
    fetchedAt,
  });

describe("investment tabs over the fake sheet (real runner)", () => {
  it("web writes a position, entries and a price; Android pulls the same numbers; then quiet", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    web.svc.checkpoints.create({
      at: "2026-11-01T00:00:00+07:00",
      amount: 40_000_000,
    });
    const pos = web.svc.investments.create({ product: "ring" });
    const afterBuy = web.svc.investments.addEntry(pos.id, {
      kind: "buy",
      qtyMilli: 2_000,
      amount: 16_600_000,
      occurredAt: "2026-11-10T10:00:00+07:00",
    });
    const buy = afterBuy.entries[0];
    web.svc.investments.addEntry(pos.id, {
      kind: "sell",
      qtyMilli: 500,
      amount: 4_250_000,
      occurredAt: "2026-11-12T10:00:00+07:00",
    });
    const p = price(web, "2026-11-13", 8_400_000, "2026-11-13T10:00:00Z");

    const r = await web.runner.run();
    // 1 checkpoint + 1 position + 2 entries + 1 price
    expect(r).toMatchObject({ ok: true, pushed: 5, conflicts: 0 });
    expect(sheets.rows(TAB_INVESTMENTS)[0]).toEqual([
      ...INVESTMENTS_TAB.header,
    ]);
    expect(sheets.rows(TAB_INVESTMENTS)[1]?.slice(0, 4)).toEqual([
      "Nhẫn tròn 999.9 · Phú Quý",
      "Nhẫn tròn 999.9",
      "Phú Quý",
      pos.id,
    ]);
    expect(sheets.rows(TAB_INVESTMENT_ENTRIES)[0]).toEqual([
      ...INVESTMENT_ENTRIES_TAB.header,
    ]);
    expect(
      sheets
        .rows(TAB_INVESTMENT_ENTRIES)
        .slice(1)
        .map((row) => row.slice(0, 3)),
    ).toEqual(
      expect.arrayContaining([
        ["Nhẫn tròn 999.9 · Phú Quý", "Mua 2 chỉ", 16_600_000],
        ["Nhẫn tròn 999.9 · Phú Quý", "Bán 0,5 chỉ", 4_250_000],
      ]),
    );
    expect(sheets.rows(TAB_ASSET_PRICES)).toEqual([
      [...ASSET_PRICES_TAB.header],
      [
        "2026-11-13",
        "Phú Quý · Nhẫn tròn 999.9",
        8_400_000,
        assetPriceId("phuquy", "ring", "2026-11-13"),
        "phuquy",
        "ring",
        "2026-11-13",
        8_400_000,
        8_700_000,
        "2026-11-13T10:00:00Z",
        p.updatedAt,
        "",
        "web",
      ],
    ]);

    const android = makeDev("android", sheets, clock);
    expect(await android.runner.run()).toMatchObject({ ok: true, pulled: 5 });
    const w = dump(web.db);
    const a = dump(android.db);
    expect(a.investments).toEqual(w.investments);
    expect(a.investmentEntries).toEqual(w.investmentEntries);
    expect(a.assetPrices).toEqual(w.assetPrices);
    expectConverged(sheets, web, android);

    // Android computes the same position and cash balance from synced rows
    const pw = web.svc.investments.get(pos.id);
    const pa = android.svc.investments.get(pos.id);
    expect(pa).toMatchObject({
      heldMilli: 1_500,
      cost: pw.cost,
      realizedPnl: pw.realizedPnl,
      value: 12_600_000,
    });
    expect(
      android.svc.checkpoints.balance("2026-11-30T00:00:00+07:00"),
    ).toEqual(web.svc.checkpoints.balance("2026-11-30T00:00:00+07:00"));
    expect(
      android.svc.checkpoints.balance("2026-11-30T00:00:00+07:00").balance,
    ).toBe(40_000_000 - 16_600_000 + 4_250_000);

    for (const d of [web, android, web]) {
      sheets.resetCalls();
      expect(quiet(await d.runner.run())).toBe(true);
    }

    // Android edits the buy; web gets the new average and balance
    if (!buy) throw new Error("setup");
    android.svc.investments.updateEntry(buy.id, { amount: 16_000_000 });
    await runAll(android, web);
    expectConverged(sheets, web, android);
    expect(web.svc.investments.get(pos.id).totalBought).toBe(16_000_000);
  });

  it("two devices write the same day's price offline → one row (same id), the later write wins", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const android = makeDev("android", sheets, clock);
    const pw = price(web, "2026-12-01", 8_300_000, "2026-12-01T03:00:00Z");
    const pa = price(android, "2026-12-01", 8_350_000, "2026-12-01T08:00:00Z");
    expect(pw.id).toBe(pa.id);
    await runAll(web, android, web);
    expectConverged(sheets, web, android);
    const rows = lwwSheetRecords(sheets).assetPrices.rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.record).toMatchObject({
      buy: 8_350_000,
      origin: "android",
    });
    for (const d of [web, android]) {
      expect(d.svc.investments.listPrices().map((x) => x.buy)).toEqual([
        8_350_000,
      ]);
    }
    // the next day is a new row; the old day stays
    price(web, "2026-12-02", 8_400_000, "2026-12-02T10:00:00Z");
    await runAll(web, android);
    expectConverged(sheets, web, android);
    expect(android.svc.investments.listPrices()).toHaveLength(2);
  });

  it("a position without price syncs at cost; deleting it on Android removes it (and its entries) on web", async () => {
    const sheets = createFakeSheets();
    const clock = makeClock();
    const web = makeDev("web", sheets, clock);
    const pos = web.svc.investments.create({ product: "sjc", provider: "pnj" });
    web.svc.investments.addEntry(pos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 9_000_000,
      occurredAt: "2026-12-01T10:00:00+07:00",
    });
    await runAll(web);
    const android = makeDev("android", sheets, clock);
    await runAll(android);
    expect(android.svc.investments.list()).toEqual([
      expect.objectContaining({ id: pos.id, heldMilli: 1_000, noPrice: true }),
    ]);
    // deleting the position on Android removes its effect on web
    android.svc.investments.softDelete(pos.id);
    await runAll(android, web);
    expectConverged(sheets, web, android);
    expect(web.svc.investments.list()).toEqual([]);
    expect(dump(web.db).investmentEntries[0]?.deletedAt).not.toBeNull();
  });
});
