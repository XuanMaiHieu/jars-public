import { readFileSync } from "node:fs";
import type { LocalDataService } from "@jars/core";
import { describe, expect, it, vi } from "vitest";
import type { PriceFetcher } from "./fetcher";
import { createPriceService } from "./price-service";
import type { FetchLike, PriceStore, Provider, Quote } from "./types";

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

type Investment = Awaited<
  ReturnType<LocalDataService["listInvestments"]>
>[number];
function position(
  provider: Provider,
  firstAt: string,
  heldMilli = 1_000,
): Investment {
  return {
    id: `${provider}-id`,
    asset: "gold",
    product: "ring",
    provider,
    name: "test",
    note: null,
    sortOrder: 0,
    updatedAt: firstAt,
    deletedAt: null,
    origin: "web",
    heldMilli,
    cost: 1,
    avgCostPerChi: 1,
    avgCostPerUnit: 1,
    realizedPnl: 0,
    totalBought: 1,
    totalSold: 0,
    investNet: -1,
    price: null,
    noPrice: true,
    value: 1,
    unrealizedPnl: null,
    unrealizedPct: null,
    todayChange: null,
    entryCount: 1,
    firstAt,
    lastAt: firstAt,
  };
}

describe("price service", () => {
  it("requests Phú Quý + PNJ always, plus providers with live holdings", async () => {
    const calls: ({ providers?: Provider[]; force?: boolean } | undefined)[] =
      [];
    const getQuotes: PriceFetcher["getQuotes"] = async (options) => {
      calls.push(options);
      return { quotes: [] };
    };
    const service = createPriceService({
      service: {
        listInvestments: async () => [
          position("pnj", "2026-11-20T00:00:00+07:00"),
          position("btmc", "2026-11-20T00:00:00+07:00", 0),
        ],
      },
      store: emptyStore(),
      fetch: noFetch,
      now: () => new Date("2026-12-01T05:00:00Z"),
      fetcher: { getQuotes },
    });
    await service.status();
    expect(calls).toEqual([{ providers: ["phuquy", "pnj", "ancarat"] }]);
  });

  it("also requests BTMC when its API key is configured, even without holdings", async () => {
    const calls: ({ providers?: Provider[]; force?: boolean } | undefined)[] =
      [];
    const service = createPriceService({
      service: { listInvestments: async () => [] },
      store: emptyStore(),
      fetch: noFetch,
      now: () => new Date("2026-12-01T05:00:00Z"),
      btmcApiKey: "test-key",
      fetcher: {
        getQuotes: async (options) => {
          calls.push(options);
          return { quotes: [] };
        },
      },
    });
    await service.status();
    expect(calls).toEqual([
      { providers: ["phuquy", "pnj", "btmc", "ancarat"] },
    ]);
  });

  it("returns every available BTMC silver quote for all configured shops", async () => {
    const service = createPriceService({
      service: { listInvestments: async () => [] },
      store: emptyStore(),
      fetch: async (url) => ({
        ok: true,
        status: 200,
        text: async () =>
          url.includes("api.btmc.vn")
            ? fixture("btmc-silver-2026-12-01.json")
            : url.includes("pnj.io")
              ? fixture("pnj.json")
              : url.includes("phuquygroup.vn/giavang")
                ? fixture("phuquy-current.html")
                : "",
      }),
      now: () => new Date("2026-12-01T05:00:00Z"),
      btmcApiKey: "test-key",
    });

    const result = await service.status();

    expect(
      result.quotes
        .filter((item) => item.quote?.asset === "silver")
        .map(({ provider, product }) => `${provider}:${product}`)
        .sort(),
    ).toEqual([
      "ancarat:silver_10l",
      "ancarat:silver_1kg",
      "ancarat:silver_500g",
      "ancarat:silver_5l",
      "btmc:silver_1kg",
      "btmc:silver_1l",
      "btmc:silver_500g",
      "btmc:silver_5l",
      "phuquy:silver_1kg",
      "phuquy:silver_1l",
      "phuquy:silver_5l",
    ]);
  });

  it("does not backfill Phú Quý HTML for a silver holding", async () => {
    const silver = {
      ...position("phuquy", "2026-11-20T00:00:00+07:00"),
      asset: "silver" as const,
      product: "silver_1l" as const,
    };
    const fetch = vi.fn(noFetch);
    const service = createPriceService({
      service: { listInvestments: async () => [silver] },
      store: emptyStore(),
      fetch,
      now: () => new Date("2026-12-01T05:00:00Z"),
      sleep: async () => {},
    });
    await service.ensureBackfill();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("backfills from the first VN date, coalesces concurrent calls, and runs once per day", async () => {
    let resolveFetch:
      | ((value: {
          ok: boolean;
          status: number;
          text(): Promise<string>;
        }) => void)
      | undefined;
    let fetchCalls = 0;
    const fetch: FetchLike = () => {
      fetchCalls += 1;
      return new Promise((resolve) => {
        resolveFetch = resolve;
      });
    };
    const saved: string[] = [];
    const store: PriceStore = {
      latest: async () => undefined,
      has: async () => false,
      saveDaily: async (quote: Quote, date: string) => {
        saved.push(`${date}:${quote.product}`);
      },
    };
    const investment = position("phuquy", "2026-11-20T23:30:00+07:00");
    const service = createPriceService({
      service: { listInvestments: async () => [investment] },
      store,
      fetch,
      now: () => new Date("2026-11-21T02:00:00Z"),
      sleep: async () => {},
    });
    const first = service.ensureBackfill();
    const second = service.ensureBackfill();
    await vi.waitFor(() => expect(fetchCalls).toBe(1));
    expect(fetchCalls).toBe(1);
    resolveFetch?.({
      ok: true,
      status: 200,
      text: async () =>
        readFileSync(
          new URL(
            "./__fixtures__/phuquy-xemlai-2026-11-20.txt",
            import.meta.url,
          ),
          "utf8",
        ),
    });
    await Promise.all([first, second]);
    expect(saved).toEqual(["2026-11-20:ring"]);
    await service.ensureBackfill();
    expect(fetchCalls).toBe(1);
  });

  it("backfills again the same day when an earlier back-dated buy appears", async () => {
    const urls: string[] = [];
    const fetch: FetchLike = async (url) => {
      urls.push(url);
      return { ok: false, status: 503, text: async () => "" };
    };
    let first = "2026-11-29T10:00:00+07:00";
    const service = createPriceService({
      service: {
        listInvestments: async () => [position("phuquy", first)],
      },
      store: emptyStore(),
      fetch,
      now: () => new Date("2026-12-01T05:00:00Z"),
      sleep: async () => {},
    });
    await service.ensureBackfill();
    const afterFirst = urls.length;
    expect(afterFirst).toBeGreaterThan(0);
    await service.ensureBackfill();
    expect(urls.length).toBe(afterFirst);
    first = "2026-11-25T10:00:00+07:00";
    await service.ensureBackfill();
    expect(urls.length).toBeGreaterThan(afterFirst);
    expect(urls.some((u) => u.endsWith("date=2026-11-25"))).toBe(true);
  });

  it("chỉ backfill các product vàng Phú Quý đang giữ và tự bù khi mua thêm product mới trong ngày", async () => {
    const saved: string[] = [];
    const store: PriceStore = {
      latest: async () => undefined,
      has: async () => false,
      saveDaily: async (quote: Quote, date: string) => {
        saved.push(`${date}:${quote.product}`);
      },
    };
    const held = [position("phuquy", "2026-11-20T10:00:00+07:00")];
    const fetch: FetchLike = async () => ({
      ok: true,
      status: 200,
      text: async () => fixture("phuquy-xemlai-2026-11-20.txt"),
    });
    const service = createPriceService({
      service: { listInvestments: async () => held },
      store,
      fetch,
      now: () => new Date("2026-11-21T02:00:00Z"),
      sleep: async () => {},
    });

    await service.ensureBackfill();
    expect(saved).toEqual(["2026-11-20:ring"]);

    held.push({
      ...position("phuquy", "2026-11-20T10:00:00+07:00"),
      id: "phuquy-sjc-id",
      product: "sjc",
    });
    await service.ensureBackfill();
    expect(saved).toEqual([
      "2026-11-20:ring",
      "2026-11-20:ring",
      "2026-11-20:sjc",
    ]);
  });
});

function emptyStore(): PriceStore {
  return {
    latest: async () => undefined,
    saveDaily: async () => {},
    has: async () => false,
  };
}
const noFetch: FetchLike = async () => ({
  ok: false,
  status: 503,
  text: async () => "",
});
