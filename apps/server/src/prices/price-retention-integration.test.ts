import { readFileSync } from "node:fs";
import { LocalDataService } from "@jars/core";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../db";
import { createPriceService } from "./price-service";
import { createPriceStore } from "./service-store";

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

describe("price-retention integration", () => {
  it("vẫn trả giá live cho mọi tiệm nhưng chỉ ghi DB asset_prices đúng mã đang nắm giữ", async () => {
    const db = openDatabase(":memory:");
    const dataService = new LocalDataService(db.db, { origin: "web" });
    const pos = await dataService.createInvestment({
      provider: "phuquy",
      product: "ring",
    });
    await dataService.addInvestmentEntry(pos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 14_000_000,
      occurredAt: "2026-12-01T08:00:00+07:00",
    });
    const priceService = createPriceService({
      service: dataService,
      store: createPriceStore({ service: dataService }),
      fetch: async (url) => ({
        ok: true,
        status: 200,
        text: async () =>
          fixture(url.includes("pnj.io") ? "pnj.json" : "phuquy-current.html"),
      }),
      now: () => new Date("2026-12-01T05:00:00Z"),
    });

    const result = await priceService.status();
    expect(result.quotes.length).toBeGreaterThanOrEqual(4);
    const persisted = await dataService.listAssetPrices();
    expect(persisted.map((row) => `${row.provider}:${row.product}`)).toEqual([
      "phuquy:ring",
    ]);
    db.close();
  });

  it("mã không nắm giữ vẫn validateQuote (>15%) và fallback stale bằng RAM mà không ghi DB", async () => {
    const db = openDatabase(":memory:");
    const dataService = new LocalDataService(db.db, { origin: "web" });
    let tick = 0;
    const pnjBody = (sell: number) =>
      JSON.stringify({
        updateDate: "01/12/2026 12:00:00",
        data: [
          {
            tensp: "Nhẫn Trơn PNJ 999.9",
            giamua: 14_000,
            giaban: sell,
          },
        ],
      });
    let currentSell = 14_200;
    const priceService = createPriceService({
      service: dataService,
      store: createPriceStore({ service: dataService }),
      fetch: async (url) => ({
        ok: true,
        status: 200,
        text: async () =>
          url.includes("pnj.io")
            ? pnjBody(currentSell)
            : fixture("phuquy-current.html"),
      }),
      now: () => new Date(Date.parse("2026-12-01T05:00:00Z") + tick * 65_000),
    });

    await priceService.status();
    tick = 1;
    currentSell = 22_000;
    const refreshed = await priceService.refresh();
    const pnjRing = refreshed.quotes.find(
      (q) => q.provider === "pnj" && q.product === "ring",
    );
    expect(pnjRing).toMatchObject({
      stale: true,
      quote: { sell: 14_200_000 },
      error: "giá bán chênh quá 15% so với lần trước",
    });
    expect(await dataService.listAssetPrices()).toEqual([]);
    db.close();
  });

  it("khi giữ cả vàng và bạc với BTMC key, trả đủ 17 mã live nhưng chỉ ghi 2 mã đang giữ", async () => {
    const db = openDatabase(":memory:");
    const dataService = new LocalDataService(db.db, { origin: "web" });
    const goldPos = await dataService.createInvestment({
      provider: "phuquy",
      product: "ring",
    });
    await dataService.addInvestmentEntry(goldPos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 14_000_000,
      occurredAt: "2026-12-01T08:00:00+07:00",
    });
    const silverPos = await dataService.createInvestment({
      asset: "silver",
      provider: "ancarat",
      product: "silver_1kg",
    });
    await dataService.addInvestmentEntry(silverPos.id, {
      kind: "buy",
      qtyMilli: 1_000,
      amount: 55_000_000,
      occurredAt: "2026-12-01T08:00:00+07:00",
    });

    const priceService = createPriceService({
      service: dataService,
      store: createPriceStore({ service: dataService }),
      fetch: async (url) => ({
        ok: true,
        status: 200,
        text: async () =>
          url.includes("api.btmc.vn")
            ? fixture("btmc-silver-2026-12-01.json")
            : fixture(
                url.includes("pnj.io") ? "pnj.json" : "phuquy-current.html",
              ),
      }),
      now: () => new Date("2026-12-01T05:00:00Z"),
      btmcApiKey: "test-key",
    });

    const result = await priceService.status();
    expect(result.quotes.length).toBeGreaterThanOrEqual(15);
    const persisted = await dataService.listAssetPrices();
    expect(
      persisted.map((row) => `${row.provider}:${row.product}`).sort(),
    ).toEqual(["ancarat:silver_1kg", "phuquy:ring"]);
    db.close();
  });
});
