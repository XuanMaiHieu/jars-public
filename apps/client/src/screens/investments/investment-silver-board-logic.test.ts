import type { AssetPrice, InvestmentView } from "@jars/core";
import { describe, expect, it } from "vitest";
import type { PriceResult } from "../../data/price-api";
import {
  buildSilverPriceBoard,
  findBestSilverProviders,
  SILVER_DESKTOP_TABLE_LAYOUT,
  silverDesktopProviderGroupMinWidth,
  silverDesktopTableContentWidth,
  silverDesktopTableMinWidth,
} from "./investment-silver-board-logic";

const q = (
  provider: "phuquy" | "btmc" | "ancarat",
  product:
    | "silver_1l"
    | "silver_5l"
    | "silver_10l"
    | "silver_500g"
    | "silver_1kg",
  buy: number,
  sell: number,
  stale?: true,
): PriceResult => ({
  provider,
  product,
  quote: {
    provider,
    product,
    buy,
    sell,
    fetchedAt: stale ? "2026-11-30T10:00:00Z" : "2026-12-01T05:30:00Z",
    sourceTime: stale ? "2026-11-30T10:00:00Z" : "2026-12-01T05:30:00Z",
  },
  ...(stale ? { stale: true as const } : {}),
});

const y = (
  provider: "phuquy" | "btmc" | "ancarat",
  product:
    | "silver_1l"
    | "silver_5l"
    | "silver_10l"
    | "silver_500g"
    | "silver_1kg",
  buy: number,
  sell: number,
): AssetPrice => ({
  id: `p-${provider}-${product}`,
  provider,
  product,
  date: "2026-11-30",
  buy,
  sell,
  fetchedAt: "2026-11-30T10:00:00Z",
  updatedAt: "2026-11-30T10:00:00Z",
  deletedAt: null,
  origin: "web",
});

const pos = (
  provider: "phuquy" | "btmc" | "ancarat",
  product:
    | "silver_1l"
    | "silver_5l"
    | "silver_10l"
    | "silver_500g"
    | "silver_1kg",
  heldMilli: number,
): InvestmentView => ({
  id: `inv-${provider}-${product}`,
  asset: "silver",
  product,
  provider,
  name: `${product} ${provider}`,
  note: null,
  sortOrder: 0,
  updatedAt: "2026-12-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
  heldMilli,
  cost: 40_000_000,
  avgCostPerChi: 150_000,
  avgCostPerUnit: 1_500_000,
  realizedPnl: 0,
  totalBought: 40_000_000,
  totalSold: 0,
  investNet: -40_000_000,
  price: null,
  noPrice: false,
  value: 40_000_000,
  unrealizedPnl: 0,
  unrealizedPct: 0,
  todayChange: 0,
  entryCount: 1,
  firstAt: "2026-12-01T09:00:00+07:00",
  lastAt: "2026-12-01T09:00:00+07:00",
});

describe("buildSilverPriceBoard & findBestSilverProviders", () => {
  it("lưới desktop giữ 1 cột quy cách và 6 cột giá trước khi bật cuộn", () => {
    expect(SILVER_DESKTOP_TABLE_LAYOUT).toMatchObject({
      specMinWidth: 130,
      priceMinWidth: 96,
      specFlex: 1.2,
      priceFlex: 1,
      gap: 10,
      horizontalPadding: 18,
    });
    expect(silverDesktopProviderGroupMinWidth()).toBe(202);
    expect(silverDesktopTableMinWidth()).toBe(802);
  });

  it("bề rộng nội dung = khung khi đủ chỗ, tối thiểu 802 khi khung hẹp hoặc chưa đo", () => {
    expect(silverDesktopTableContentWidth(883)).toBe(883);
    expect(silverDesktopTableContentWidth(883.6)).toBe(883);
    expect(silverDesktopTableContentWidth(700)).toBe(802);
    expect(silverDesktopTableContentWidth(0)).toBe(802);
  });

  it("không có quote bạc → empty: true", () => {
    const board = buildSilverPriceBoard([], [], [], { todayVn: "2026-12-01" });
    expect(board.empty).toBe(true);
    expect(board.emptyMessage).toBe("Chưa lấy được giá");
  });

  it("chọn ô tốt nhất, hoà hoặc < 2 hãng không tô, thiếu quy cách hiện 'Không bán loại này' + '—'", () => {
    const quotes: PriceResult[] = [
      // 1 kg: Phú Quý mua cao nhất, Ancarat bán thấp nhất
      q("phuquy", "silver_1kg", 1_537_996, 1_585_996),
      q("btmc", "silver_1kg", 1_516_962, 1_596_960),
      q("ancarat", "silver_1kg", 1_478_775, 1_535_603),
      // 10 lượng: chỉ 1 hãng (Ancarat) → không tô
      q("ancarat", "silver_10l", 1_511_000, 1_559_000),
      // 5 lượng: hoà mua vào (Phú Quý = BTMC = 1.538.000) → bestBuy = null
      q("phuquy", "silver_5l", 1_538_000, 1_586_000),
      q("btmc", "silver_5l", 1_538_000, 1_597_000),
    ];
    const yesterday = [y("phuquy", "silver_1kg", 1_530_000, 1_578_000)];
    const positions = [pos("ancarat", "silver_1kg", 266_667)];

    const board = buildSilverPriceBoard(quotes, yesterday, positions, {
      todayVn: "2026-12-01",
    });
    expect(board.empty).toBe(false);

    // 1 kg mobile
    const kg = board.mobileBySpec.silver_1kg;
    expect(kg.rows[0]?.bestBuy).toBe(true); // Phú Quý
    expect(kg.rows[2]?.bestSell).toBe(true); // Ancarat
    expect(kg.rows[2]?.sub).toContain("giữ 1 thỏi");
    expect(kg.pieceNote).toContain("1 thỏi = 26,6667 lượng");
    expect(kg.pieceNote).toContain("rẻ nhất ≈ 40.949.465 ₫/thỏi");

    // 1 lượng: pieceNote = null
    expect(board.mobileBySpec.silver_1l.pieceNote).toBeNull();

    // 10 lượng: Phú Quý & BTMC không bán → disabled + "—"
    const l10 = board.mobileBySpec.silver_10l;
    expect(l10.rows[0]?.disabled).toBe(true);
    expect(l10.rows[0]?.sub).toBe("Không bán loại này");
    expect(l10.rows[0]?.buyText).toBe("—");
    expect(l10.rows[2]?.bestBuy).toBe(false);
    expect(l10.rows[2]?.bestSell).toBe(false);

    // 5 lượng: hoà mua vào → không tô bestBuy
    const l5 = board.mobileBySpec.silver_5l;
    expect(l5.rows.some((r) => r.bestBuy)).toBe(false);
    expect(l5.rows[0]?.bestSell).toBe(true);

    // Desktop ma trận: 5 quy cách × 3 hãng × 2 ô
    expect(board.desktopRows).toHaveLength(5);
    const kgDesktop = board.desktopRows[4];
    expect(kgDesktop?.heldText).toBe("giữ 1 thỏi Ancarat");
    expect(kgDesktop?.groups[2]?.cells[0]?.targetMode).toBe("ban");
    expect(kgDesktop?.groups[2]?.cells[1]?.targetMode).toBe("mua");
    expect(board.desktopRows[2]?.groups[0]?.cells[0]?.hasQuote).toBe(false);
    expect(board.desktopRows[2]?.groups[0]?.cells[0]?.valueText).toBe("—");
  });

  it("quote stale không tham gia chọn ô tốt nhất", () => {
    const res = findBestSilverProviders(
      new Map([
        [
          "phuquy",
          {
            quote: {
              provider: "phuquy",
              product: "silver_1l",
              buy: 2_000_000,
              sell: 1_000_000,
              fetchedAt: "2026-11-30T10:00:00Z",
              stale: true,
            },
          },
        ],
        [
          "btmc",
          {
            quote: {
              provider: "btmc",
              product: "silver_1l",
              buy: 1_517_000,
              sell: 1_597_000,
              fetchedAt: "2026-12-01T05:30:00Z",
              stale: false,
            },
          },
        ],
      ]),
    );
    expect(res).toEqual({ bestBuy: null, bestSell: null });
  });
});
