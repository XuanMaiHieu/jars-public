import type { InvestmentOverview, InvestmentView } from "@jars/core";
import { describe, expect, it } from "vitest";
import type { PriceResult } from "../../data/price-api";
import {
  buildPriceHint,
  buildPriceStatusBanner,
  formatQuoteTimestamp,
  formatShopRadioPrice,
  pickQuoteForPosition,
  prefillPricePerChi,
} from "./investment-price-logic";

const makePosition = (
  overrides: Partial<InvestmentView> = {},
): InvestmentView => ({
  id: "inv-1",
  asset: "gold",
  product: "ring",
  provider: "phuquy",
  name: "Nhẫn tròn 999.9 · Phú Quý",
  note: null,
  sortOrder: 0,
  updatedAt: "2026-12-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
  heldMilli: 4000,
  cost: 54_300_000,
  avgCostPerChi: 13_575_000,
  avgCostPerUnit: 13_575_000,
  realizedPnl: 0,
  totalBought: 54_300_000,
  totalSold: 0,
  investNet: -54_300_000,
  price: {
    date: "2026-12-01",
    buy: 13_650_000,
    sell: 14_050_000,
    fetchedAt: "2026-12-01T07:20:00Z",
    stale: false,
  },
  noPrice: false,
  value: 54_600_000,
  unrealizedPnl: 300_000,
  unrealizedPct: (300_000 / 54_300_000) * 100,
  todayChange: 400_000,
  entryCount: 3,
  firstAt: "2026-10-01T09:00:00+07:00",
  lastAt: "2026-11-15T09:00:00+07:00",
  ...overrides,
});

const makeOverview = (positions: InvestmentView[]): InvestmentOverview => ({
  today: "2026-12-01",
  cash: 92_614_257,
  investValue: 54_600_000,
  cost: 54_300_000,
  unrealizedPnl: 300_000,
  realizedPnl: 0,
  totalAssets: 147_214_257,
  todayChange: 400_000,
  positions,
});

describe("chọn quote đúng tiệm + sản phẩm (không trộn tiệm)", () => {
  const quotes: PriceResult[] = [
    {
      provider: "phuquy",
      product: "ring",
      quote: {
        provider: "phuquy",
        product: "ring",
        buy: 13_650_000,
        sell: 14_050_000,
        fetchedAt: "2026-12-01T07:20:00Z",
        sourceTime: "2026-12-01T07:20:00.000Z",
      },
    },
    {
      provider: "pnj",
      product: "sjc",
      stale: true,
      quote: {
        provider: "pnj",
        product: "sjc",
        buy: 13_500_000,
        sell: 14_100_000,
        fetchedAt: "2026-11-30T10:00:00Z",
      },
    },
  ];

  it("chọn đúng quote của tiệm + sản phẩm, điền sell khi mua và buy khi bán", () => {
    const pqRing = pickQuoteForPosition(quotes, [], "phuquy", "ring");
    expect(pqRing?.buy).toBe(13_650_000);
    expect(pqRing?.sell).toBe(14_050_000);
    expect(prefillPricePerChi("mua", pqRing)).toBe(14_050_000);
    expect(prefillPricePerChi("ban", pqRing)).toBe(13_650_000);

    // Không có quote BTMC -> không lấy nhầm Phú Quý hay PNJ
    expect(pickQuoteForPosition(quotes, [], "btmc", "ring")).toBeNull();
  });

  it("fallback về giá trong overview khi quotes rỗng (Android native)", () => {
    const fallback = pickQuoteForPosition(
      [],
      [makePosition()],
      "phuquy",
      "ring",
    );
    expect(fallback?.buy).toBe(13_650_000);
    expect(fallback?.sell).toBe(14_050_000);
  });
});

describe("formatQuoteTimestamp & buildPriceHint", () => {
  it("định dạng sourceTime/fetchedAt sang HH:mm dd/MM theo giờ Asia/Ho_Chi_Minh, gồm qua nửa đêm UTC", () => {
    expect(
      formatQuoteTimestamp({
        sourceTime: "2026-11-30T11:23:00.000Z",
        fetchedAt: "2026-12-01T01:00:00.000Z",
      }),
    ).toBe("18:23 30/11");

    expect(
      formatQuoteTimestamp({
        fetchedAt: "2026-11-30T18:30:00.000Z",
      }),
    ).toBe("01:30 01/12");

    expect(
      formatQuoteTimestamp({
        sourceTime: "2026-12-01T08:05:00+07:00",
        fetchedAt: "2026-12-01T01:06:00Z",
      }),
    ).toBe("08:05 01/12");
  });

  it("buildPriceHint không hiện chuỗi ISO thô ở form Mua và Bán", () => {
    const quote = {
      provider: "phuquy" as const,
      product: "ring" as const,
      buy: 13_650_000,
      sell: 14_050_000,
      fetchedAt: "2026-12-01T01:00:00.000Z",
      sourceTime: "2026-11-30T11:23:00.000Z",
      stale: false,
    };
    const buyHint = buildPriceHint("mua", "phuquy", quote);
    expect(buyHint).toContain("Giá bán ra Phú Quý lúc 18:23 30/11");
    expect(buyHint).not.toContain("T11:23");

    const sellHint = buildPriceHint("ban", "phuquy", quote);
    expect(sellHint).toContain("Giá mua vào Phú Quý lúc 18:23 30/11");

    const editBuyHint = buildPriceHint("mua", "phuquy", quote, {
      kind: "buy",
      occurredAt: "2026-12-05T09:12:00+07:00",
    });
    expect(editBuyHint).toBe(
      "Giá lúc mua 05/12 (giữ nguyên khi sửa, sửa tay được).",
    );

    const editSellHint = buildPriceHint("ban", "phuquy", quote, {
      kind: "sell",
      occurredAt: "2026-12-05T09:12:00+07:00",
    });
    expect(editSellHint).toBe(
      "Giá lúc bán 05/12 (giữ nguyên khi sửa, sửa tay được).",
    );

    expect(formatShopRadioPrice("mua", quote)).toBe(
      "bán ra 14.050.000 · 18:23",
    );
    expect(formatShopRadioPrice("ban", quote)).toBe(
      "mua vào 13.650.000 · 18:23",
    );
  });
});

describe("buildPriceStatusBanner (1 tiệm, nhiều tiệm, stale từng phần)", () => {
  it("1 tiệm → text giữ nguyên (fresh, Android sync, lỗi 503)", () => {
    const overview = makeOverview([makePosition()]);
    const liveQuotes: PriceResult[] = [
      {
        provider: "phuquy",
        product: "ring",
        quote: {
          provider: "phuquy",
          product: "ring",
          buy: 13_650_000,
          sell: 14_050_000,
          fetchedAt: "2026-12-01T07:20:00Z",
          sourceTime: "2026-11-30T11:23:00.000Z",
        },
      },
    ];
    const banner = buildPriceStatusBanner(overview, liveQuotes);
    expect(banner?.warning).toBe(false);
    expect(banner?.message).toBe(
      "Giá Phú Quý lúc 18:23 30/11. Vàng tính theo giá mua vào (giá tiệm trả khi bạn bán lại).",
    );

    const androidBanner = buildPriceStatusBanner(overview, [], {
      canRefreshPrices: false,
    });
    expect(androidBanner?.canRetry).toBe(false);
    expect(androidBanner?.message).toContain("Giá cập nhật qua đồng bộ");

    const errBanner = buildPriceStatusBanner(overview, [], {
      canRefreshPrices: true,
      priceError: true,
    });
    expect(errBanner?.warning).toBe(true);
    expect(errBanner?.canRetry).toBe(true);
    expect(errBanner?.message).toContain(
      "Không lấy được giá mới — đang dùng giá đã lưu",
    );
  });

  it("2 tiệm khác giờ → nêu đúng cả 2 theo thứ tự giữ, không lặp tiệm", () => {
    const pqRing = makePosition({
      id: "inv-pq-ring",
      provider: "phuquy",
      product: "ring",
      price: {
        date: "2026-12-01",
        buy: 13_650_000,
        sell: 14_050_000,
        fetchedAt: "2026-12-01T03:05:00+07:00",
        stale: false,
      },
    });
    const pqSjc = makePosition({
      id: "inv-pq-sjc",
      provider: "phuquy",
      product: "sjc",
      price: {
        date: "2026-12-01",
        buy: 13_700_000,
        sell: 14_100_000,
        fetchedAt: "2026-12-01T10:05:00+07:00",
        stale: false,
      },
    });
    const pnjSjc = makePosition({
      id: "inv-pnj-sjc",
      provider: "pnj",
      product: "sjc",
      price: {
        date: "2026-12-01",
        buy: 13_600_000,
        sell: 14_000_000,
        fetchedAt: "2026-12-01T10:04:00+07:00",
        stale: false,
      },
    });

    const quotes: PriceResult[] = [
      {
        provider: "phuquy",
        product: "ring",
        quote: {
          provider: "phuquy",
          product: "ring",
          buy: 13_650_000,
          sell: 14_050_000,
          fetchedAt: "2026-12-01T10:05:00+07:00",
          sourceTime: "2026-12-01T10:05:00+07:00",
        },
      },
      {
        provider: "pnj",
        product: "sjc",
        quote: {
          provider: "pnj",
          product: "sjc",
          buy: 13_600_000,
          sell: 14_000_000,
          fetchedAt: "2026-12-01T10:04:00+07:00",
          sourceTime: "2026-12-01T10:04:00+07:00",
        },
      },
    ];

    const banner = buildPriceStatusBanner(
      makeOverview([pqRing, pqSjc, pnjSjc]),
      quotes,
    );
    expect(banner?.warning).toBe(false);
    expect(banner?.providerLabel).toBe("Phú Quý");
    expect(banner?.timeLabel).toBe("10:05 01/12");
    expect(banner?.message).toBe(
      "Giá Phú Quý lúc 10:05 01/12 · PNJ lúc 10:04 01/12. Vàng tính theo giá mua vào (giá tiệm trả khi bạn bán lại).",
    );

    const androidBanner = buildPriceStatusBanner(
      makeOverview([pqRing, pnjSjc]),
      [],
      { canRefreshPrices: false },
    );
    expect(androidBanner?.warning).toBe(false);
    expect(androidBanner?.message).toBe(
      "Giá Phú Quý lúc 03:05 01/12 · PNJ lúc 10:04 01/12 · Giá cập nhật qua đồng bộ.",
    );
  });

  it("1 tiệm stale + 1 tiệm tươi → nhánh stale chỉ nêu tiệm stale", () => {
    const pqFresh = makePosition({
      id: "inv-pq",
      provider: "phuquy",
      product: "ring",
      price: {
        date: "2026-12-01",
        buy: 13_650_000,
        sell: 14_050_000,
        fetchedAt: "2026-12-01T10:05:00+07:00",
        stale: false,
      },
    });
    const pnjStale = makePosition({
      id: "inv-pnj",
      provider: "pnj",
      product: "sjc",
      price: {
        date: "2026-11-30",
        buy: 13_500_000,
        sell: 13_900_000,
        fetchedAt: "2026-11-30T17:00:00+07:00",
        stale: true,
      },
    });

    const quotes: PriceResult[] = [
      {
        provider: "phuquy",
        product: "ring",
        quote: {
          provider: "phuquy",
          product: "ring",
          buy: 13_650_000,
          sell: 14_050_000,
          fetchedAt: "2026-12-01T10:05:00+07:00",
        },
      },
      {
        provider: "pnj",
        product: "sjc",
        stale: true,
        quote: {
          provider: "pnj",
          product: "sjc",
          buy: 13_500_000,
          sell: 13_900_000,
          fetchedAt: "2026-11-30T17:00:00+07:00",
        },
      },
    ];

    const banner = buildPriceStatusBanner(
      makeOverview([pqFresh, pnjStale]),
      quotes,
    );
    expect(banner?.warning).toBe(true);
    expect(banner?.stale).toBe(true);
    expect(banner?.canRetry).toBe(true);
    expect(banner?.message).toBe(
      "PNJ chưa trả giá mới. Đang dùng giá lúc 17:00 30/11.",
    );
    expect(banner?.message).not.toContain("Phú Quý");

    const androidStale = buildPriceStatusBanner(
      makeOverview([pqFresh, pnjStale]),
      [],
      { canRefreshPrices: false },
    );
    expect(androidStale?.warning).toBe(true);
    expect(androidStale?.stale).toBe(true);
    expect(androidStale?.message).toBe(
      "PNJ chưa có giá mới (lúc 17:00 30/11). Giá cập nhật qua đồng bộ.",
    );
    expect(androidStale?.message).not.toContain("Phú Quý");
  });
});
