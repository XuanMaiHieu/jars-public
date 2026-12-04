import type { AssetPrice, InvestmentView } from "@jars/core";
import { describe, expect, it } from "vitest";
import type { PriceResult } from "../../data/price-api";
import {
  buildPriceBoard,
  formatPriceBoardDelta,
  pickYesterdayPrices,
} from "./investment-price-board-logic";

const makeQuote = (
  provider: "phuquy" | "pnj" | "btmc",
  product: "ring" | "sjc",
  buy: number,
  sell: number,
  opts?: {
    stale?: true;
    fetchedAt?: string;
    sourceTime?: string;
    error?: string;
  },
): PriceResult => ({
  provider,
  product,
  ...(opts?.error
    ? { error: opts.error }
    : {
        quote: {
          provider,
          product,
          buy,
          sell,
          fetchedAt: opts?.fetchedAt ?? "2026-12-01T07:20:00Z",
          ...(opts?.sourceTime ? { sourceTime: opts.sourceTime } : {}),
        },
      }),
  ...(opts?.stale ? { stale: true as const } : {}),
});

const makeAssetPrice = (
  provider: "phuquy" | "pnj" | "btmc",
  product: "ring" | "sjc",
  date: string,
  buy: number,
  sell: number,
): AssetPrice => ({
  id: `p-${provider}-${product}-${date}`,
  provider,
  product,
  date,
  buy,
  sell,
  fetchedAt: `${date}T10:00:00Z`,
  updatedAt: `${date}T10:00:00Z`,
  deletedAt: null,
  origin: "web",
});

const makePosition = (
  provider: "phuquy" | "pnj" | "btmc",
  product: "ring" | "sjc",
  heldMilli: number,
): InvestmentView => ({
  id: `inv-${provider}-${product}`,
  asset: "gold",
  product,
  provider,
  name: `${product} ${provider}`,
  note: null,
  sortOrder: 0,
  updatedAt: "2026-12-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
  heldMilli,
  cost: 50_000_000,
  avgCostPerChi: 13_500_000,
  avgCostPerUnit: 13_500_000,
  realizedPnl: 0,
  totalBought: 50_000_000,
  totalSold: 0,
  investNet: -50_000_000,
  price: null,
  noPrice: false,
  value: 50_000_000,
  unrealizedPnl: 0,
  unrealizedPct: 0,
  todayChange: 0,
  entryCount: 1,
  firstAt: "2026-11-01T09:00:00+07:00",
  lastAt: "2026-11-01T09:00:00+07:00",
});

describe("pickYesterdayPrices & formatPriceBoardDelta", () => {
  it("chọn giá chốt gần nhất trước hôm nay và ẩn delta khi thiếu hôm qua", () => {
    const picked = pickYesterdayPrices(
      [
        makeAssetPrice("phuquy", "ring", "2026-11-28", 13_500_000, 13_900_000),
        makeAssetPrice("phuquy", "ring", "2026-11-30", 13_600_000, 14_000_000),
        makeAssetPrice("phuquy", "ring", "2026-12-01", 13_650_000, 14_050_000),
      ],
      "2026-12-01",
    );
    expect(picked.get("phuquy:ring")?.date).toBe("2026-11-30");
    expect(formatPriceBoardDelta(null)).toBeNull();
    expect(formatPriceBoardDelta(0)).toEqual({ text: "— 0", color: "tx3" });
    expect(formatPriceBoardDelta(499)).toEqual({ text: "▲ <1k", color: "inc" });
    expect(formatPriceBoardDelta(-499)).toEqual({
      text: "▼ <1k",
      color: "exp",
    });
    expect(formatPriceBoardDelta(50_000)).toEqual({
      text: "▲ 50k",
      color: "inc",
    });
    expect(formatPriceBoardDelta(-20_000)).toEqual({
      text: "▼ 20k",
      color: "exp",
    });
  });
});

describe("buildPriceBoard", () => {
  it("không có quote nào → trả empty: true với thông báo 'Chưa lấy được giá'", () => {
    const board = buildPriceBoard([], [], [], { todayVn: "2026-12-01" });
    expect(board.empty).toBe(true);
    expect(board.emptyMessage).toBe("Chưa lấy được giá");
  });

  it("chọn ô mua vào cao nhất / bán ra thấp nhất duy nhất, hoà thì không tô, tính targetMode desktop", () => {
    const quotes: PriceResult[] = [
      makeQuote("phuquy", "ring", 13_650_000, 14_050_000), // sell thấp nhất
      makeQuote("pnj", "ring", 13_540_000, 14_160_000),
      makeQuote("btmc", "ring", 13_700_000, 14_100_000), // buy cao nhất
      // SJC hoà nhau (cùng buy 13.650.000 ở phuquy & btmc, cùng sell 14.220.000 ở phuquy & btmc)
      makeQuote("phuquy", "sjc", 13_650_000, 14_220_000),
      makeQuote("pnj", "sjc", 13_600_000, 14_250_000),
      makeQuote("btmc", "sjc", 13_650_000, 14_220_000),
    ];
    const yesterday = [
      makeAssetPrice("phuquy", "ring", "2026-11-30", 13_600_000, 14_000_000),
      makeAssetPrice("pnj", "ring", "2026-11-30", 13_560_000, 14_160_000),
    ];
    const positions = [makePosition("phuquy", "ring", 4300)];

    const board = buildPriceBoard(quotes, yesterday, positions, {
      todayVn: "2026-12-01",
    });
    expect(board.empty).toBe(false);
    expect(board.mobileStampWarning).toBe(false);
    expect(board.mobileStamp).toBe("Cập nhật 14:20 · đơn vị đồng/chỉ");

    // Mobile Nhẫn: Phú Quý bestSell, BTMC bestBuy; Phú Quý hiện giữ 4,3 chỉ
    const pqRing = board.mobileRows.ring[0];
    const btmcRing = board.mobileRows.ring[2];
    expect(pqRing?.bestSell).toBe(true);
    expect(pqRing?.bestBuy).toBe(false);
    expect(pqRing?.sub).toBe("giữ 4,3 chỉ · 14:20");
    expect(pqRing?.buyDelta?.text).toBe("▲ 50k");
    expect(btmcRing?.bestBuy).toBe(true);
    expect(btmcRing?.buyDelta).toBeNull(); // thiếu hôm qua → ẩn

    // SJC hoà → không ô nào được tô
    expect(board.mobileRows.sjc.some((r) => r.bestBuy || r.bestSell)).toBe(
      false,
    );

    // Desktop targetMode: Phú Quý nhẫn mua vào → "ban" (vì đang giữ), bán ra → "mua"; PNJ nhẫn mua vào → "mua"
    const pqDesktop = board.desktopRows[0];
    const pnjDesktop = board.desktopRows[1];
    expect(pqDesktop?.heldText).toBe("giữ 4,3 chỉ nhẫn");
    expect(pqDesktop?.cells[0]?.targetMode).toBe("ban");
    expect(pqDesktop?.cells[1]?.targetMode).toBe("mua");
    expect(pnjDesktop?.cells[0]?.targetMode).toBe("mua");
  });

  it("đánh dấu warn khi có tiệm stale hoặc lỗi 1 tiệm không có quote", () => {
    const quotes: PriceResult[] = [
      makeQuote("phuquy", "ring", 13_650_000, 14_050_000),
      makeQuote("pnj", "ring", 13_540_000, 14_160_000, {
        stale: true,
        fetchedAt: "2026-11-30T10:00:00Z", // 17:00 hôm qua
      }),
      {
        provider: "btmc",
        product: "ring",
        error: "chưa cấu hình BTMC",
      },
    ];
    const board = buildPriceBoard(quotes, [], [], { todayVn: "2026-12-01" });
    expect(board.empty).toBe(false);
    expect(board.mobileStampWarning).toBe(true);
    expect(board.mobileStamp).toContain("PNJ chưa có giá mới");
    expect(board.mobileStamp).toContain("17:00 hôm qua");
    expect(board.mobileRows.ring[1]?.subWarning).toBe(true);
    expect(board.mobileRows.ring[2]?.buyText).toBe("—");
    expect(board.mobileRows.ring[2]?.subWarning).toBe(true);
  });

  it("không dùng quote stale để chọn ô tốt nhất hoặc tính delta", () => {
    const board = buildPriceBoard(
      [
        makeQuote("phuquy", "ring", 14_000_000, 14_100_000, { stale: true }),
        makeQuote("pnj", "ring", 13_600_000, 14_200_000),
        makeQuote("btmc", "ring", 13_700_000, 14_300_000),
      ],
      [makeAssetPrice("phuquy", "ring", "2026-11-30", 13_500_000, 14_000_000)],
      [],
      { todayVn: "2026-12-01" },
    );
    const stale = board.mobileRows.ring[0];
    expect(stale?.bestBuy).toBe(false);
    expect(stale?.bestSell).toBe(false);
    expect(stale?.buyDelta).toBeNull();
    expect(stale?.sellDelta).toBeNull();
  });
});
