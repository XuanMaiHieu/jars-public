import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { backfillPhuQuy } from "./backfill";
import { parseBtmc } from "./btmc";
import { createPriceFetcher, type PriceResult } from "./fetcher";
import { parsePhuQuy } from "./phuquy";
import { parsePnj } from "./pnj";
import {
  pairsForProviders,
  pairsForSource,
  sourcesForPairs,
} from "./price-sources";
import { msUntilNext1700 } from "./schedule";
import type { FetchLike, PriceStore, Product, Provider, Quote } from "./types";
import { validateQuote } from "./validate";

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");
const quote = (
  provider: Provider,
  product: Product,
  buy = 14_000_000,
  sell = 14_500_000,
): Quote => ({
  provider,
  product,
  buy,
  sell,
  fetchedAt: "2026-09-18T04:43:00.000Z",
});

class MemoryStore implements PriceStore {
  values = new Map<string, Quote>();
  daily = new Map<string, Quote>();
  latest(provider: Provider, product: Product): Promise<Quote | undefined> {
    return Promise.resolve(this.values.get(`${provider}:${product}`));
  }
  saveDaily(value: Quote, date: string): Promise<void> {
    this.daily.set(`${date}:${value.provider}:${value.product}`, value);
    this.values.set(`${value.provider}:${value.product}`, value);
    return Promise.resolve();
  }
  has(provider: Provider, product: Product, date: string): Promise<boolean> {
    return Promise.resolve(this.daily.has(`${date}:${provider}:${product}`));
  }
}
const response = (body: string, ok = true) => ({
  ok,
  status: ok ? 200 : 503,
  text: () => Promise.resolve(body),
});
const btmcRow = (index: number, name: string, buy: string, sell: string) => ({
  "@row": String(index),
  [`@n_${index}`]: name,
  [`@pb_${index}`]: buy,
  [`@ps_${index}`]: sell,
  [`@d_${index}`]: "01/12/2026 11:41",
});
const pair = (provider: Provider, product: Product) => ({ provider, product });

describe("price parsers", () => {
  it("parses Phú Quý current and history tables and ignores unrelated products", () => {
    expect(
      parsePhuQuy(fixture("phuquy-current.html")).items.map((row) => [
        row.product,
        row.buy,
        row.sell,
      ]),
    ).toEqual([
      ["sjc", 14_400_000, 14_600_000],
      ["ring", 14_300_000, 14_500_000],
    ]);
    expect(parsePhuQuy(fixture("phuquy-history.html")).sourceTime).toBe(
      "2026-09-16T17:00:00.000Z",
    );
  });
  it("parses real Phú Quý pages (giavang 30/11/2026 and XemLai 20/11/2026)", () => {
    const live = parsePhuQuy(fixture("phuquy-live-2026-11-30.txt"));
    expect(live.items.map((row) => [row.product, row.buy, row.sell])).toEqual([
      ["sjc", 13_000_000, 13_570_000],
      ["ring", 13_000_000, 13_400_000],
    ]);
    expect(live.sourceTime).toBe("2026-11-30T11:23:00.000Z");
    const history = parsePhuQuy(fixture("phuquy-xemlai-2026-11-20.txt"));
    expect(
      history.items.map((row) => [row.product, row.buy, row.sell]),
    ).toEqual([
      ["sjc", 12_870_000, 13_420_000],
      ["ring", 12_870_000, 13_270_000],
    ]);
  });
  it("parses PNJ thousands and BTMC latest per name; normalizes Vietnamese accents", () => {
    expect(
      parsePnj(fixture("pnj.json")).map((row) => [row.product, row.buy]),
    ).toEqual([
      ["sjc", 14_400_000],
      ["ring", 14_300_000],
    ]);
    expect(
      parseBtmc(fixture("btmc.json")).map((row) => [row.product, row.buy]),
    ).toEqual([
      ["sjc", 14_400_000],
      ["ring", 14_300_000],
    ]);
  });

  it("parses BTMC silver by provider and package, normalizing to VND/lượng", () => {
    const rows = parseBtmc(fixture("btmc-silver-2026-12-01.json"));
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          provider: "phuquy",
          product: "silver_1l",
          buy: 1_540_000,
        }),
        expect.objectContaining({
          provider: "btmc",
          product: "silver_500g",
          buy: 1_516_962,
        }),
        expect.objectContaining({
          provider: "ancarat",
          product: "silver_10l",
          buy: 1_514_000,
        }),
      ]),
    );
  });

  it("does not classify ambiguous or non-investment silver rows", () => {
    const rows = [
      "BẠC MIẾNG PHÚ QUÝ 11 LƯỢNG (PHÚ QUÝ)",
      "BẠC MIẾNG PHÚ QUÝ 15 LƯỢNG (PHÚ QUÝ)",
      "BẠC THỎI PHÚ QUÝ 11 KG (PHÚ QUÝ)",
      "BẠC MỸ NGHỆ PHÚ QUÝ 1 LƯỢNG (PHÚ QUÝ)",
      "BẠC TRANG SỨC PHÚ QUÝ 1 LƯỢNG (PHÚ QUÝ)",
      "BẠC NHẪN PHÚ QUÝ 1 LƯỢNG (PHÚ QUÝ)",
      "BẠC NHẪN TRÒN 1 LƯỢNG (PHÚ QUÝ)",
    ].map((name, index) => ({
      "@row": String(index + 1),
      [`@n_${index + 1}`]: name,
      [`@pb_${index + 1}`]: "1500000",
      [`@ps_${index + 1}`]: "1600000",
      [`@d_${index + 1}`]: "01/12/2026 11:41",
    }));
    expect(parseBtmc(JSON.stringify({ DataList: { Data: rows } }))).toEqual([]);
  });
});

describe("price sources", () => {
  it("maps provider-product pairs to their distinct sources", () => {
    const phuquy = [pair("phuquy", "ring"), pair("phuquy", "silver_1l")];
    expect(pairsForProviders(["phuquy"])).toEqual([
      pair("phuquy", "ring"),
      pair("phuquy", "sjc"),
      pair("phuquy", "silver_1l"),
      pair("phuquy", "silver_5l"),
      pair("phuquy", "silver_10l"),
      pair("phuquy", "silver_500g"),
      pair("phuquy", "silver_1kg"),
    ]);
    expect(phuquy).toEqual(
      expect.arrayContaining([
        { provider: "phuquy", product: "ring" },
        { provider: "phuquy", product: "silver_1l" },
      ]),
    );
    expect(sourcesForPairs(phuquy)).toEqual([
      "phuquy-html",
      "phuquy-silver-html",
      "btmc",
    ]);
    expect(pairsForSource("btmc")).toContainEqual({
      provider: "ancarat",
      product: "silver_1kg",
    });
  });
});

describe("price validation and fetching", () => {
  it("calls Phú Quý HTML after BTMC cached Phú Quý silver", async () => {
    const urls: string[] = [];
    const fetcher = createPriceFetcher({
      fetch: async (url) => {
        urls.push(url);
        return response(
          url.includes("api.btmc.vn")
            ? fixture("btmc-silver-2026-12-01.json")
            : url.includes("pnj.io")
              ? fixture("pnj.json")
              : fixture("phuquy-current.html"),
        );
      },
      now: () => new Date("2026-12-01T05:00:00Z"),
      store: new MemoryStore(),
      btmcApiKey: "test-key",
    });
    await fetcher.getQuotes({ pairs: [pair("btmc", "silver_1l")] });
    const result = await fetcher.getQuotes({
      pairs: [
        pair("phuquy", "ring"),
        pair("phuquy", "sjc"),
        pair("pnj", "ring"),
        pair("pnj", "sjc"),
        pair("btmc", "silver_1l"),
        pair("ancarat", "silver_1l"),
      ],
    });
    expect(
      urls.filter((url) => url.includes("phuquygroup.vn/giavang")),
    ).toHaveLength(1);
    expect(urls.filter((url) => url.includes("api.btmc.vn"))).toHaveLength(1);
    expect(result.quotes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          provider: "phuquy",
          product: "ring",
          quote: expect.anything(),
        }),
        expect.objectContaining({
          provider: "phuquy",
          product: "sjc",
          quote: expect.anything(),
        }),
      ]),
    );
  });

  it("keeps Phú Quý gold stale while BTMC refreshes its silver", async () => {
    const store = new MemoryStore();
    const gold = quote("phuquy", "ring");
    let calls = 0;
    store.values.set("phuquy:ring", gold);
    const fetcher = createPriceFetcher({
      fetch: async (url) => {
        calls += 1;
        return response(
          url.includes("api.btmc.vn")
            ? fixture("btmc-silver-2026-12-01.json")
            : "",
          url.includes("api.btmc.vn"),
        );
      },
      now: () => new Date("2026-12-01T05:00:00Z"),
      store,
      btmcApiKey: "test-key",
    });
    const result = await fetcher.getQuotes({
      pairs: [pair("phuquy", "ring"), pair("phuquy", "silver_1l")],
    });
    expect(
      result.quotes.filter(
        (item) => item.provider === "phuquy" && item.product === "ring",
      ),
    ).toMatchObject([{ quote: gold, stale: true }]);
    expect(
      result.quotes.find(
        (item) => item.provider === "phuquy" && item.product === "silver_1l",
      ),
    ).toMatchObject({ quote: expect.objectContaining({ buy: 1_540_000 }) });
    expect(
      new Set(result.quotes.map((item) => `${item.provider}:${item.product}`))
        .size,
    ).toBe(result.quotes.length);
    expect(calls).toBe(3);
  });

  it("continues BTMC gold after an invalid silver row", async () => {
    const store = new MemoryStore();
    const oldSilver = {
      ...quote("btmc", "silver_1l", 1_500_000, 1_600_000),
      asset: "silver" as const,
    };
    store.values.set("btmc:silver_1l", oldSilver);
    const body = JSON.stringify({
      DataList: {
        Data: [
          btmcRow(
            1,
            "BẠC MIẾNG BẠC RỒNG THĂNG LONG Ag 999 1 LƯỢNG (BẠC RỒNG THĂNG LONG Ag 999)",
            "100000",
            "100000",
          ),
          btmcRow(
            2,
            "NHẪN TRÒN TRƠN VÀNG RỒNG THĂNG LONG",
            "14000000",
            "14500000",
          ),
          btmcRow(3, "VÀNG MIẾNG SJC 999.9", "14000000", "14500000"),
        ],
      },
    });
    let calls = 0;
    const fetcher = createPriceFetcher({
      fetch: async () => {
        calls += 1;
        return response(body);
      },
      now: () => new Date("2026-12-01T05:00:00Z"),
      store,
      btmcApiKey: "test-key",
    });
    const result = await fetcher.getQuotes({
      pairs: [
        pair("btmc", "ring"),
        pair("btmc", "sjc"),
        pair("btmc", "silver_1l"),
      ],
    });
    expect(result.quotes.find((item) => item.product === "ring")).toMatchObject(
      { quote: expect.objectContaining({ buy: 14_000_000 }) },
    );
    expect(
      result.quotes.find((item) => item.product === "silver_1l"),
    ).toMatchObject({
      quote: oldSilver,
      stale: true,
      error: expect.stringContaining("ngoài khoảng"),
    });
    expect(calls).toBe(1);
  });

  it("isolates a failed silver daily save from fresh BTMC gold quotes", async () => {
    const store: PriceStore = {
      latest: async () => undefined,
      has: async () => false,
      saveDaily: async (value) => {
        if (value.product === "silver_1l") throw new Error("disk full");
      },
    };
    const body = JSON.stringify({
      DataList: {
        Data: [
          btmcRow(
            1,
            "NHẪN TRÒN TRƠN VÀNG RỒNG THĂNG LONG",
            "14000000",
            "14500000",
          ),
          btmcRow(2, "VÀNG MIẾNG SJC 999.9", "14000000", "14500000"),
          btmcRow(
            3,
            "BẠC MIẾNG BẠC RỒNG THĂNG LONG Ag 999 1 LƯỢNG (BẠC RỒNG THĂNG LONG Ag 999)",
            "1500000",
            "1600000",
          ),
        ],
      },
    });
    const fetcher = createPriceFetcher({
      fetch: async () => response(body),
      now: () => new Date("2026-12-01T05:00:00Z"),
      store,
      btmcApiKey: "test-key",
    });

    await expect(
      fetcher.getQuotes({
        pairs: [pair("btmc", "ring"), pair("btmc", "sjc")],
      }),
    ).resolves.toMatchObject({
      quotes: [
        { provider: "btmc", product: "ring", quote: expect.anything() },
        { provider: "btmc", product: "sjc", quote: expect.anything() },
      ],
    });
  });

  it("uses stored Phú Quý silver when BTMC is not configured", async () => {
    const store = new MemoryStore();
    const saved = {
      ...quote("phuquy", "silver_1l", 1_500_000, 1_600_000),
      asset: "silver" as const,
    };
    store.values.set("phuquy:silver_1l", saved);
    let calls = 0;
    const fetcher = createPriceFetcher({
      fetch: async () => {
        calls += 1;
        return response(fixture("phuquy-current.html"));
      },
      now: () => new Date("2026-12-01T05:00:00Z"),
      store,
    });
    const result = await fetcher.getQuotes({
      pairs: [
        pair("phuquy", "ring"),
        pair("phuquy", "sjc"),
        pair("phuquy", "silver_1l"),
      ],
    });
    expect(
      result.quotes.find((item) => item.product === "silver_1l"),
    ).toMatchObject({ quote: saved, stale: true, error: "chưa cấu hình BTMC" });
    expect(calls).toBe(2);
  });

  it("calls BTMC once for Phú Quý, BTMC and Ancarat", async () => {
    const urls: string[] = [];
    const fetcher = createPriceFetcher({
      fetch: async (url) => {
        urls.push(url);
        return response(
          url.includes("api.btmc.vn")
            ? fixture("btmc-silver-2026-12-01.json")
            : fixture("phuquy-current.html"),
        );
      },
      now: () => new Date("2026-12-01T05:00:00Z"),
      store: new MemoryStore(),
      btmcApiKey: "test-key",
    });
    await fetcher.getQuotes({
      pairs: [
        pair("phuquy", "ring"),
        pair("phuquy", "silver_1l"),
        pair("btmc", "ring"),
        pair("btmc", "silver_1l"),
        pair("ancarat", "silver_10l"),
      ],
    });
    expect(urls.filter((url) => url.includes("api.btmc.vn"))).toHaveLength(1);
  });

  it("enforces price bounds, buy/sell order and 15 percent movement", () => {
    expect(
      validateQuote(quote("pnj", "ring", 1_000_000, 100_000_000)),
    ).toBeUndefined();
    expect(validateQuote(quote("pnj", "ring", 999_999, 1_000_000))).toContain(
      "ngoài khoảng",
    );
    expect(
      validateQuote(quote("pnj", "ring", 15_000_000, 14_000_000)),
    ).toContain("lớn hơn");
    expect(
      validateQuote(
        quote("pnj", "ring", 14_000_000, 17_000_000),
        quote("pnj", "ring"),
      ),
    ).toContain("15%");
    expect(
      validateQuote(
        quote("btmc", "ring", 14_000_000, 17_000_000),
        quote("pnj", "ring"),
      ),
    ).toBeUndefined();
    expect(
      validateQuote({
        ...quote("phuquy", "silver_1l", 500_000, 5_000_000),
        asset: "silver",
      }),
    ).toBeUndefined();
    expect(
      validateQuote({
        ...quote("phuquy", "silver_1l", 499_999, 500_000),
        asset: "silver",
      }),
    ).toContain("ngoài khoảng");
  });

  it("caches five minutes, throttles forced refresh for 60 seconds, and stores VN day", async () => {
    const store = new MemoryStore();
    let timestamp = Date.parse("2026-09-18T16:59:59.000Z");
    let calls = 0;
    const fetch: FetchLike = async () => {
      calls++;
      return response(fixture("phuquy-current.html"));
    };
    const fetcher = createPriceFetcher({
      fetch,
      now: () => new Date(timestamp),
      store,
    });
    const phuquyGold = [pair("phuquy", "ring"), pair("phuquy", "sjc")];
    const result = await fetcher.getQuotes({ pairs: phuquyGold });
    expect(calls).toBe(1);
    expect(result.quotes).toHaveLength(2);
    expect([...store.daily.keys()]).toContain("2026-09-18:phuquy:ring");
    await fetcher.getQuotes({ pairs: phuquyGold });
    expect(calls).toBe(1);
    timestamp += 10_000;
    expect(
      (await fetcher.getQuotes({ pairs: phuquyGold, force: true })).throttled,
    ).toBe(true);
    timestamp += 51_000;
    await fetcher.getQuotes({ pairs: phuquyGold, force: true });
    expect(calls).toBe(2);
  });

  it("falls back only to that provider and labels the quote stale", async () => {
    const store = new MemoryStore();
    store.values.set("pnj:ring", quote("pnj", "ring"));
    store.values.set(
      "btmc:ring",
      quote("btmc", "ring", 12_000_000, 12_500_000),
    );
    const fetcher = createPriceFetcher({
      fetch: async () => response("unusable", false),
      now: () => new Date("2026-09-18T12:00:00Z"),
      store,
      btmcApiKey: "test-key",
    });
    const result = await fetcher.getQuotes({ providers: ["pnj", "btmc"] });
    const pnj = result.quotes.find(
      (item: PriceResult) => item.provider === "pnj" && item.product === "ring",
    );
    expect(pnj?.stale).toBe(true);
    expect(pnj?.quote?.provider).toBe("pnj");
    expect(
      result.quotes.find(
        (item) => item.provider === "pnj" && item.product === "sjc",
      )?.quote,
    ).toBeUndefined();
    expect(
      result.quotes.find(
        (item) => item.provider === "btmc" && item.product === "ring",
      )?.quote?.sell,
    ).toBe(12_500_000);
  });

  it("gets all three shops' silver from one BTMC request, including without holdings", async () => {
    const urls: string[] = [];
    const fetcher = createPriceFetcher({
      fetch: async (url) => {
        urls.push(url);
        return response(
          url.includes("api.btmc.vn")
            ? fixture("btmc-silver-2026-12-01.json")
            : fixture("phuquy-current.html"),
        );
      },
      now: () => new Date("2026-12-01T05:00:00Z"),
      store: new MemoryStore(),
      btmcApiKey: "test-key",
    });
    const result = await fetcher.getQuotes({
      pairs: [
        pair("phuquy", "silver_1l"),
        pair("btmc", "silver_1l"),
        pair("ancarat", "silver_10l"),
      ],
    });
    expect(urls.filter((url) => url.includes("api.btmc.vn"))).toHaveLength(1);
    expect(
      new Set(
        result.quotes
          .filter((item) => item.quote?.asset === "silver")
          .map((item) => item.provider),
      ),
    ).toEqual(new Set(["phuquy", "btmc", "ancarat"]));
  });

  it("uses stored silver quotes as stale when BTMC fails", async () => {
    const store = new MemoryStore();
    const saved = {
      ...quote("btmc", "silver_1l", 1_500_000, 1_600_000),
      asset: "silver" as const,
    };
    store.values.set("btmc:silver_1l", saved);
    const fetcher = createPriceFetcher({
      fetch: async () => response("unavailable", false),
      now: () => new Date("2026-12-01T05:00:00Z"),
      store,
      btmcApiKey: "test-key",
    });
    const result = await fetcher.getQuotes({
      pairs: [pair("btmc", "silver_1l")],
    });
    expect(
      result.quotes.find((item) => item.product === "silver_1l"),
    ).toMatchObject({ quote: saved, stale: true });
  });

  it("keeps gold BTMC error results when the response has no rows and the store is empty", async () => {
    const fetcher = createPriceFetcher({
      fetch: async () => response(JSON.stringify({ DataList: { Data: [] } })),
      now: () => new Date("2026-12-01T05:00:00Z"),
      store: new MemoryStore(),
      btmcApiKey: "test-key",
    });
    const result = await fetcher.getQuotes({
      pairs: [pair("btmc", "ring"), pair("btmc", "sjc")],
    });
    expect(result.quotes.map((item) => item.product).sort()).toEqual([
      "ring",
      "sjc",
    ]);
    for (const item of result.quotes) {
      expect(item.quote).toBeUndefined();
      expect(item.error).toBeTruthy();
    }
  });

  it("hides never-priced silver sizes when BTMC fails, but keeps gold errors", async () => {
    const fetcher = createPriceFetcher({
      fetch: async () => response("unavailable", false),
      now: () => new Date("2026-12-01T05:00:00Z"),
      store: new MemoryStore(),
      btmcApiKey: "test-key",
    });
    const result = await fetcher.getQuotes({ providers: ["ancarat", "btmc"] });
    expect(
      result.quotes.filter((item) => item.provider === "ancarat"),
    ).toHaveLength(0);
    expect(
      result.quotes
        .filter((item) => item.provider === "btmc")
        .map((item) => item.product)
        .sort(),
    ).toEqual(["ring", "sjc"]);
  });
});

describe("BTMC key from config", () => {
  it("does not call the network without a key and falls back to stored BTMC prices", async () => {
    const store = new MemoryStore();
    store.values.set(
      "btmc:ring",
      quote("btmc", "ring", 12_000_000, 12_500_000),
    );
    const urls: string[] = [];
    const fetcher = createPriceFetcher({
      fetch: async (url) => {
        urls.push(url);
        return response("{}");
      },
      now: () => new Date("2026-09-18T12:00:00Z"),
      store,
    });
    const result = await fetcher.getQuotes({ providers: ["btmc"] });
    expect(urls).toEqual([]);
    const ring = result.quotes.find((item) => item.product === "ring");
    expect(ring?.error).toBe("chưa cấu hình BTMC");
    expect(ring?.stale).toBe(true);
  });

  it("reports unconfigured BTMC and keeps Ancarat's stored silver quote", async () => {
    const store = new MemoryStore();
    const saved = {
      ...quote("ancarat", "silver_1l", 1_500_000, 1_600_000),
      asset: "silver" as const,
    };
    store.values.set("ancarat:silver_1l", saved);
    const fetcher = createPriceFetcher({
      fetch: async () => response("{}"),
      now: () => new Date("2026-12-01T05:00:00Z"),
      store,
    });
    const result = await fetcher.getQuotes({ providers: ["ancarat"] });
    expect(
      result.quotes.find((item) => item.product === "silver_1l"),
    ).toMatchObject({
      quote: saved,
      stale: true,
      error: "chưa cấu hình BTMC",
    });
  });

  it("puts the configured key in the BTMC request URL", async () => {
    const urls: string[] = [];
    const fetcher = createPriceFetcher({
      fetch: async (url) => {
        urls.push(url);
        return response(fixture("btmc.json"));
      },
      now: () => new Date("2026-09-18T12:00:00Z"),
      store: new MemoryStore(),
      btmcApiKey: "test-key",
    });
    await fetcher.getQuotes({ providers: ["btmc"] });
    expect(urls).toEqual([
      "https://api.btmc.vn/api/BTMCAPI/getpricebtmc?key=test-key",
    ]);
  });
});

describe("history backfill and schedule", () => {
  it("skips existing dates and waits between requests", async () => {
    const store = new MemoryStore();
    await store.saveDaily(quote("phuquy", "ring"), "2026-09-17");
    await store.saveDaily(quote("phuquy", "sjc"), "2026-09-17");
    const urls: string[] = [];
    const sleeps: number[] = [];
    const fetch: FetchLike = async (url) => {
      urls.push(url);
      return response(fixture("phuquy-history.html"));
    };
    const result = await backfillPhuQuy({
      fetch,
      store,
      from: "2026-09-17",
      to: "2026-09-17",
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    expect(result).toEqual({ fetched: 0, errors: 0 });
    const second = await backfillPhuQuy({
      fetch,
      store,
      from: "2026-09-18",
      to: "2026-09-18",
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    expect(second.errors).toBe(1);
    expect(urls).toHaveLength(1);
    expect(sleeps).toEqual([]);

    const rateStore = new MemoryStore();
    const rateSleeps: number[] = [];
    let requests = 0;
    const rateFetch: FetchLike = async (url) => {
      requests++;
      const requestedDate = new URL(url).searchParams.get("date") ?? "";
      const [year, month, day] = requestedDate.split("-");
      const body = fixture("phuquy-history.html").replace(
        "17/09/2026",
        `${day}/${month}/${year}`,
      );
      return response(body);
    };
    const rateResult = await backfillPhuQuy({
      fetch: rateFetch,
      store: rateStore,
      from: "2026-09-17",
      to: "2026-09-18",
      sleep: async (ms) => {
        rateSleeps.push(ms);
      },
    });
    expect(requests).toBe(2);
    expect(rateResult).toEqual({ fetched: 2, errors: 0 });
    expect(rateSleeps).toHaveLength(1);
    expect(rateSleeps[0]).toBeGreaterThan(0);
    expect(rateSleeps[0]).toBeLessThanOrEqual(1000);
  });

  it("computes the next 17:00 in Vietnam before and after the boundary", () => {
    expect(msUntilNext1700(new Date("2026-09-18T09:00:00.000Z"))).toBe(
      60 * 60_000,
    );
    expect(msUntilNext1700(new Date("2026-09-18T10:00:00.000Z"))).toBe(
      24 * 60 * 60_000,
    );
  });
});
