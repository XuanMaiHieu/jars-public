/**
 * Codecs of the three investment tabs (ADR 21, I-02): display columns A–C
 * (written, never read) + machine columns in `*_SYNC_COLUMNS` order. Round
 * trip per table, display lookups, the deterministic `asset_prices` id,
 * malformed rows.
 */
import {
  ASSET_PRICE_SYNC_COLUMNS,
  INVESTMENT_ENTRY_SYNC_COLUMNS,
  INVESTMENT_SYNC_COLUMNS,
} from "@jars/db";
import { describe, expect, it } from "vitest";
import { assetPriceId } from "../domain/ids";
import { NOTE_MAX_LENGTH } from "../domain/schemas";
import {
  ASSET_PRICES_TAB,
  INVESTMENT_ENTRIES_TAB,
  INVESTMENTS_TAB,
} from "../sheets/specs";
import type { DecodeResult } from "./codec-cells";
import {
  type AssetPriceRecord,
  assetPriceContentEqual,
  decodeAssetPriceRow,
  decodeInvestmentEntryRow,
  decodeInvestmentRow,
  encodeAssetPriceRow,
  encodeInvestmentEntryRow,
  encodeInvestmentRow,
  type InvestmentEntryRecord,
  type InvestmentRecord,
  investmentContentEqual,
  investmentEntryContentEqual,
} from "./investment-codecs";
import { buildDisplayLookup, decodeLwwTab, LWW_TABLES } from "./lww-tables";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const U = "2026-12-01T05:00:00.123Z";

const POS: InvestmentRecord = {
  id: id(1),
  asset: "gold",
  product: "ring",
  provider: "phuquy",
  name: "Nhẫn tròn 999.9 · Phú Quý",
  note: "vàng cưới",
  sortOrder: 2,
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};
const ENTRY: InvestmentEntryRecord = {
  id: id(2),
  investmentId: id(1),
  kind: "buy",
  qtyMilli: 2_500,
  amount: 20_750_000,
  occurredAt: "2026-12-01T09:30:00+07:00",
  note: null,
  updatedAt: U,
  deletedAt: null,
  origin: "android",
};
const PRICE: AssetPriceRecord = {
  id: assetPriceId("phuquy", "ring", "2026-12-01"),
  provider: "phuquy",
  product: "ring",
  date: "2026-12-01",
  buy: 8_300_000,
  sell: 8_600_000,
  fetchedAt: "2026-12-01T10:15:00.000Z",
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};

function ok<T>(r: DecodeResult<T>): T {
  if (r.kind !== "ok") throw new Error(`not ok: ${JSON.stringify(r)}`);
  return r.record;
}
function malformed<T>(r: DecodeResult<T>): string {
  if (r.kind !== "malformed") throw new Error(`not malformed: ${r.kind}`);
  return r.error;
}

describe("encode: display columns A–C + machine columns, one cell per header", () => {
  it("investments", () => {
    const row = encodeInvestmentRow(POS);
    expect(row).toHaveLength(INVESTMENTS_TAB.header.length);
    expect(row.slice(0, 3)).toEqual([
      "Nhẫn tròn 999.9 · Phú Quý",
      "Nhẫn tròn 999.9",
      "Phú Quý",
    ]);
    expect(row.slice(3)).toEqual([
      id(1),
      "gold",
      "ring",
      "phuquy",
      "Nhẫn tròn 999.9 · Phú Quý",
      "vàng cưới",
      2,
      U,
      "",
      "web",
    ]);
    expect(INVESTMENT_SYNC_COLUMNS).toHaveLength(row.length - 3);
  });

  it("investment_entries: position name from the lookup, kind + quantity label", () => {
    const lookup = buildDisplayLookup({ investments: [POS] });
    const row = encodeInvestmentEntryRow(ENTRY, lookup);
    expect(row).toHaveLength(INVESTMENT_ENTRIES_TAB.header.length);
    expect(row.slice(0, 3)).toEqual([
      "Nhẫn tròn 999.9 · Phú Quý",
      "Mua 2,5 chỉ",
      20_750_000,
    ]);
    expect(row.slice(3)).toEqual([
      id(2),
      id(1),
      "buy",
      2_500,
      20_750_000,
      "2026-12-01T09:30:00+07:00",
      "",
      U,
      "",
      "android",
    ]);
    expect(INVESTMENT_ENTRY_SYNC_COLUMNS).toHaveLength(row.length - 3);
    // unknown position: empty display cell, machine cells unchanged
    expect(encodeInvestmentEntryRow({ ...ENTRY, kind: "sell" })[0]).toBe("");
    expect(encodeInvestmentEntryRow({ ...ENTRY, kind: "sell" })[1]).toBe(
      "Bán 2,5 chỉ",
    );
  });

  it("asset_prices", () => {
    const row = encodeAssetPriceRow(PRICE);
    expect(row).toHaveLength(ASSET_PRICES_TAB.header.length);
    expect(row.slice(0, 3)).toEqual([
      "2026-12-01",
      "Phú Quý · Nhẫn tròn 999.9",
      8_300_000,
    ]);
    expect(row.slice(3)).toEqual([
      PRICE.id,
      "phuquy",
      "ring",
      "2026-12-01",
      8_300_000,
      8_600_000,
      "2026-12-01T10:15:00.000Z",
      U,
      "",
      "web",
    ]);
    expect(ASSET_PRICE_SYNC_COLUMNS).toHaveLength(row.length - 3);
  });
});

describe("decode: round trip", () => {
  it("every table, through the shared LWW description", () => {
    const deleted = "2026-12-02T01:00:00.000Z";
    for (const r of [POS, { ...POS, note: null, deletedAt: deleted }]) {
      const back = ok(LWW_TABLES.investments.decode(encodeInvestmentRow(r)));
      expect(back).toEqual(r);
      expect(investmentContentEqual(back, r)).toBe(true);
    }
    for (const r of [ENTRY, { ...ENTRY, kind: "sell" as const, note: "x" }]) {
      const back = ok(
        LWW_TABLES.investmentEntries.decode(encodeInvestmentEntryRow(r)),
      );
      expect(back).toEqual(r);
      expect(investmentEntryContentEqual(back, r)).toBe(true);
    }
    const back = ok(LWW_TABLES.assetPrices.decode(encodeAssetPriceRow(PRICE)));
    expect(back).toEqual(PRICE);
    expect(assetPriceContentEqual(back, PRICE)).toBe(true);
  });

  it("numbers typed as digit strings decode; occurred_at is normalised to +07:00", () => {
    const cells = encodeInvestmentEntryRow(ENTRY).map((c, i) =>
      i === 6 ? "2500" : i === 8 ? "2026-12-01T02:30:00Z" : c,
    );
    const back = ok(decodeInvestmentEntryRow(cells));
    expect(back.qtyMilli).toBe(2_500);
    expect(back.occurredAt).toBe("2026-12-01T09:30:00+07:00");
    // content equality compares instants, not strings
    expect(
      investmentEntryContentEqual(
        { ...ENTRY, updatedAt: "2026-12-01T12:00:00.123+07:00" },
        ENTRY,
      ),
    ).toBe(true);
  });

  it("decodeLwwTab: blank rows skipped, bad rows reported with their sheet row", () => {
    const good = encodeAssetPriceRow(PRICE);
    const bad = [...good];
    bad[7] = 9_000_000; // buy above sell
    const tab = decodeLwwTab("assetPrices", [good, [], bad]);
    expect(tab.rows).toEqual([{ rowIndex: 2, record: PRICE }]);
    expect(tab.malformed).toEqual([
      expect.objectContaining({
        table: "asset_prices",
        rowIndex: 4,
        id: PRICE.id,
      }),
    ]);
  });
});

describe("decode: malformed rows", () => {
  const set = (
    row: readonly (string | number)[],
    i: number,
    v: string | number,
  ) => row.map((c, k) => (k === i ? v : c));

  it("hand-typed rows (display cells only) and blank rows", () => {
    expect(decodeInvestmentRow([])).toEqual({ kind: "blank" });
    expect(malformed(decodeInvestmentRow(["Vàng", "Nhẫn", "Phú Quý"]))).toMatch(
      /hand-entered/,
    );
    expect(
      malformed(decodeInvestmentEntryRow(["Vàng", "Mua", 1_000_000])),
    ).toMatch(/hand-entered/);
    expect(malformed(decodeAssetPriceRow(["2026-12-01", "PQ", 8]))).toMatch(
      /hand-entered/,
    );
  });

  it("investments: enums, name, sort order", () => {
    const row = encodeInvestmentRow(POS);
    expect(malformed(decodeInvestmentRow(set(row, 4, "stock")))).toMatch(
      /asset/,
    );
    expect(malformed(decodeInvestmentRow(set(row, 5, "bar")))).toMatch(
      /product/,
    );
    expect(malformed(decodeInvestmentRow(set(row, 6, "doji")))).toMatch(
      /provider/,
    );
    expect(malformed(decodeInvestmentRow(set(row, 7, "")))).toMatch(/name/);
    expect(malformed(decodeInvestmentRow(set(row, 9, -1)))).toMatch(
      /sort_order/,
    );
    expect(malformed(decodeInvestmentRow(set(row, 12, "ios")))).toMatch(
      /origin/,
    );
  });

  it("investment_entries: kind, integer qty / amount > 0, ids, note length", () => {
    const row = encodeInvestmentEntryRow(ENTRY);
    expect(malformed(decodeInvestmentEntryRow(set(row, 4, "x")))).toMatch(
      /investment_id/,
    );
    expect(malformed(decodeInvestmentEntryRow(set(row, 5, "gift")))).toMatch(
      /kind/,
    );
    for (const q of [0, -1, 1.5, "2,5"]) {
      expect(malformed(decodeInvestmentEntryRow(set(row, 6, q)))).toMatch(
        /qty_milli/,
      );
    }
    for (const a of [0, -100, 10.5]) {
      expect(malformed(decodeInvestmentEntryRow(set(row, 7, a)))).toMatch(
        /amount/,
      );
    }
    expect(
      malformed(decodeInvestmentEntryRow(set(row, 8, "01/12/2026"))),
    ).toMatch(/occurred_at/);
    expect(
      malformed(
        decodeInvestmentEntryRow(set(row, 9, "x".repeat(NOTE_MAX_LENGTH + 1))),
      ),
    ).toMatch(/note/);
  });

  it("asset_prices: id must be assetPriceId(provider, product, date)", () => {
    const row = encodeAssetPriceRow(PRICE);
    // another day with the same id → not the deterministic id
    expect(malformed(decodeAssetPriceRow(set(row, 6, "2026-12-02")))).toMatch(
      /deterministic/,
    );
    expect(malformed(decodeAssetPriceRow(set(row, 3, id(9))))).toMatch(
      /deterministic/,
    );
    // consistent row for another shop decodes
    const pnj = { ...PRICE, provider: "pnj" as const };
    pnj.id = assetPriceId("pnj", "ring", "2026-12-01");
    expect(ok(decodeAssetPriceRow(encodeAssetPriceRow(pnj)))).toEqual(pnj);
  });

  it("asset_prices: prices integer > 0, buy ≤ sell, real date, fetched_at instant", () => {
    const row = encodeAssetPriceRow(PRICE);
    expect(malformed(decodeAssetPriceRow(set(row, 7, 0)))).toMatch(/buy/);
    expect(malformed(decodeAssetPriceRow(set(row, 8, 8_300_000.5)))).toMatch(
      /sell/,
    );
    expect(malformed(decodeAssetPriceRow(set(row, 7, 8_700_000)))).toMatch(
      /above sell/,
    );
    expect(malformed(decodeAssetPriceRow(set(row, 6, "2026-02-30")))).toMatch(
      /date/,
    );
    expect(malformed(decodeAssetPriceRow(set(row, 9, "hôm nay")))).toMatch(
      /fetched_at/,
    );
    expect(malformed(decodeAssetPriceRow(set(row, 5, "bar")))).toMatch(
      /product/,
    );
  });
});
