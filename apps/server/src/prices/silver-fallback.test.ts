import { describe, expect, it } from "vitest";
import { createPriceFetcher } from "./fetcher";
import type { PriceStore, Product, Provider, Quote } from "./types";

const PQ_SILVER_HTML = `
<div id="last-update-time">09:12</div>
<div id="last-update-date">09/12/2026</div>
<table class="silver-price-table"><tbody>
  <tr>
    <td class="silver-product-name">BẠC MIẾNG PHÚ QUÝ 999 1 LƯỢNG</td>
    <td class="silver-unit">VNĐ/LƯỢNG</td>
    <td class="silver-buy-price">1,552,000</td>
    <td class="silver-sell-price">1,600,000</td>
  </tr>
  <tr>
    <td class="silver-product-name">BẠC THỎI PHÚ QUÝ 999 10 LƯỢNG, 5 LƯỢNG</td>
    <td class="silver-unit">VNĐ/LƯỢNG</td>
    <td class="silver-buy-price">1,552,000</td>
    <td class="silver-sell-price">1,600,000</td>
  </tr>
</tbody></table>`;

const ANCARAT_SILVER_HTML = `
<b id="hupdTime">09:47</b><span id="hupdDate">09/12/2026</span>
<div class="tbl">
  <a class="grp lk">
    <span class="ln">Bạc tích trữ 999 bản Capsule</span>
    <div class="u">1 lượng</div><div class="v num sl">1.587.000</div><div class="v num by">1.538.000</div>
    <div class="u">5 lượng</div><div class="v num sl">7.935.000</div><div class="v num by">7.690.000</div>
  </a>
</div>`;

const BTMC_FALLBACK_JSON = JSON.stringify({
  DataList: {
    Data: [
      {
        "@row": "1",
        "@n_1": "BẠC MIẾNG 999 (PHÚ QUÝ) 1 LƯỢNG",
        "@pb_1": "1548000",
        "@ps_1": "1596000",
        "@d_1": "09/12/2026 09:00",
      },
      {
        "@row": "2",
        "@n_2": "BẠC THỎI 999 (ANCARAT) 10 LƯỢNG",
        "@pb_2": "15530000",
        "@ps_2": "16020000",
        "@d_2": "09/12/2026 09:00",
      },
      {
        "@row": "3",
        "@n_3": "BẠC MIẾNG 999 (ANCARAT) 5 LƯỢNG",
        "@pb_3": "7765000",
        "@ps_3": "8010000",
        "@d_3": "09/12/2026 09:00",
      },
    ],
  },
});

function createMemStore(): PriceStore {
  const map = new Map<string, Quote>();
  return {
    latest: async (p: Provider, pr: Product) => map.get(`${p}:${pr}`),
    saveDaily: async (q: Quote) => {
      map.set(`${q.provider}:${q.product}`, q);
    },
    has: async (p: Provider, pr: Product) => map.has(`${p}:${pr}`),
  };
}

describe("nguồn giá bạc trực tiếp và fallback BTMC", () => {
  it("ưu tiên giá trực tiếp từ giabac.phuquygroup.vn và giabac.ancarat.com/bac thay vì BTMC", async () => {
    const fetcher = createPriceFetcher({
      store: createMemStore(),
      now: () => new Date("2026-12-09T03:00:00Z"),
      btmcApiKey: "k",
      fetch: async (url) => ({
        ok: true,
        status: 200,
        text: async () =>
          url.includes("giabac.phuquygroup.vn")
            ? PQ_SILVER_HTML
            : url.includes("giabac.ancarat.com")
              ? ANCARAT_SILVER_HTML
              : BTMC_FALLBACK_JSON,
      }),
    });

    const { quotes } = await fetcher.getQuotes({
      pairs: [
        { provider: "phuquy", product: "silver_1l" },
        { provider: "phuquy", product: "silver_10l" },
        { provider: "ancarat", product: "silver_1l" },
        { provider: "ancarat", product: "silver_5l" },
        { provider: "ancarat", product: "silver_10l" },
      ],
    });
    const byKey = new Map(quotes.map((q) => [`${q.provider}:${q.product}`, q]));

    // Giá trực tiếp từ Phú Quý (1.552k / 1.600k, không bị BTMC 1.548k ghi đè) + có 10 lượng
    expect(byKey.get("phuquy:silver_1l")?.quote).toMatchObject({
      buy: 1_552_000,
      sell: 1_600_000,
    });
    expect(byKey.get("phuquy:silver_10l")?.quote).toMatchObject({
      buy: 1_552_000,
      sell: 1_600_000,
    });
    // Ancarat 1L, 5L lấy trực tiếp (1.538k / 1.587k), còn 10L thiếu ở trang gốc sẽ fallback BTMC (1.553k / 1.602k)
    expect(byKey.get("ancarat:silver_1l")?.quote).toMatchObject({
      buy: 1_538_000,
      sell: 1_587_000,
    });
    expect(byKey.get("ancarat:silver_5l")?.quote).toMatchObject({
      buy: 1_538_000,
      sell: 1_587_000,
    });
    expect(byKey.get("ancarat:silver_10l")?.quote).toMatchObject({
      buy: 1_553_000,
      sell: 1_602_000,
    });
  });

  it("tự fallback sang BTMC khi trang trực tiếp Phú Quý bị lỗi HTTP", async () => {
    const fetcher = createPriceFetcher({
      store: createMemStore(),
      now: () => new Date("2026-12-09T03:00:00Z"),
      btmcApiKey: "k",
      fetch: async (url) =>
        url.includes("giabac.phuquygroup.vn")
          ? { ok: false, status: 503, text: async () => "" }
          : { ok: true, status: 200, text: async () => BTMC_FALLBACK_JSON },
    });

    const { quotes } = await fetcher.getQuotes({
      pairs: [{ provider: "phuquy", product: "silver_1l" }],
    });
    expect(quotes[0]?.quote).toMatchObject({
      buy: 1_548_000,
      sell: 1_596_000,
    });
  });

  it("hoạt động bình thường cho bạc Phú Quý và Ancarat ngay cả khi không cấu hình BTMC_API_KEY", async () => {
    const fetcher = createPriceFetcher({
      store: createMemStore(),
      now: () => new Date("2026-12-09T03:00:00Z"),
      fetch: async (url) => ({
        ok: true,
        status: 200,
        text: async () =>
          url.includes("giabac.phuquygroup.vn")
            ? PQ_SILVER_HTML
            : ANCARAT_SILVER_HTML,
      }),
    });

    const { quotes } = await fetcher.getQuotes({
      providers: ["phuquy", "ancarat"],
    });
    const keys = quotes.map((q) => `${q.provider}:${q.product}`);
    expect(keys).toEqual(
      expect.arrayContaining([
        "phuquy:silver_1l",
        "phuquy:silver_5l",
        "phuquy:silver_10l",
        "ancarat:silver_1l",
        "ancarat:silver_5l",
      ]),
    );
    expect(
      quotes.find((q) => q.product === "silver_1l")?.error,
    ).toBeUndefined();
  });
});
