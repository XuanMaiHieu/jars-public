import type { InvestmentView } from "@jars/core";
import { describe, expect, it } from "vitest";
import type { PriceResult } from "../../data/price-api";
import { computeEntryTotal } from "./investment-form-logic";
import {
  buildSilverFormCta,
  buildSilverPriceHint,
  buildSilverShopOptions,
  resolveSilverProviderForSpec,
} from "./investment-silver-form-logic";
import {
  defaultSilverQtyMilli,
  exactPieceCount,
  formatQtyLuongInput,
  formatSilverHeldNote,
  formatSilverPieceOrLuong,
  parseQtyLuongInput,
  piecesToQtyMilli,
  setSilverLuongTenth,
  silverQuickChips,
  silverTenthChips,
  stepSilverQty,
} from "./investment-silver-logic";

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
): PriceResult => ({
  provider,
  product,
  quote: {
    provider,
    product,
    buy,
    sell,
    fetchedAt: "2026-12-01T05:30:00Z",
    sourceTime: "2026-12-01T05:30:00Z",
  },
});

const silverPos = (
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
  name: `${product} · ${provider}`,
  note: null,
  sortOrder: 0,
  updatedAt: "2026-12-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
  heldMilli,
  cost: 40_949_465,
  avgCostPerChi: 153_560,
  avgCostPerUnit: 1_535_603,
  realizedPnl: 0,
  totalBought: 40_949_465,
  totalSold: 0,
  investNet: -40_949_465,
  price: null,
  noPrice: false,
  value: 40_949_465,
  unrealizedPnl: 0,
  unrealizedPct: 0,
  todayChange: 0,
  entryCount: 1,
  firstAt: "2026-12-01T09:00:00+07:00",
  lastAt: "2026-12-01T09:00:00+07:00",
});

describe("quy đổi thỏi ↔ qty_milli, stepper, phần lẻ và parse lượng", () => {
  it("quy đổi đúng thỏi/miếng ↔ qty_milli (1 kg = 266.667, 0,5 kg = 133.333)", () => {
    expect(piecesToQtyMilli("silver_1kg", 1)).toBe(266_667);
    expect(piecesToQtyMilli("silver_1kg", 2)).toBe(533_334);
    expect(piecesToQtyMilli("silver_500g", 1)).toBe(133_333);
    expect(piecesToQtyMilli("silver_10l", 1)).toBe(100_000);
    expect(piecesToQtyMilli("silver_5l", 1)).toBe(50_000);
    expect(piecesToQtyMilli("silver_1l", 1)).toBe(10_000);

    expect(exactPieceCount("silver_1kg", 266_667)).toBe(1);
    expect(exactPieceCount("silver_1kg", 533_334)).toBe(2);
    expect(exactPieceCount("silver_1kg", 135_000)).toBeNull();
    expect(exactPieceCount("silver_1l", 10_000)).toBeNull();
    expect(formatSilverPieceOrLuong("silver_1kg", 266_667)).toBe("1 thỏi");
    expect(formatSilverPieceOrLuong("silver_1kg", 135_000)).toBe("13,5 lượng");
  });

  it("stepper ± 1 thỏi và ± 1 lượng giữ phần lẻ, bán kẹp maxMilli", () => {
    expect(stepSilverQty("silver_1kg", 266_667, 1)).toBe(533_334);
    expect(stepSilverQty("silver_1kg", 533_334, -1)).toBe(266_667);
    expect(stepSilverQty("silver_1kg", 266_667, -1)).toBe(0);
    expect(stepSilverQty("silver_1kg", 135_000, -1)).toBe(135_000);
    expect(stepSilverQty("silver_1kg", 266_667, 1, 400_000)).toBe(400_000);

    expect(stepSilverQty("silver_1l", 15_000, 1)).toBe(25_000);
    expect(stepSilverQty("silver_1l", 15_000, -1)).toBe(5_000);
  });

  it("phần lẻ 0,1 lượng và parse '13,5' lượng", () => {
    expect(setSilverLuongTenth(27_000, 1)).toBe(21_000);
    expect(setSilverLuongTenth(27_000, 0)).toBe(20_000);
    expect(setSilverLuongTenth(5_000, 0)).toBe(5_000);
    expect(setSilverLuongTenth(31_000, 8, 35_000)).toBe(31_000);

    const chips = silverTenthChips(35_000, 35_000);
    expect(chips[5]?.selected).toBe(true);
    expect(chips[6]?.disabled).toBe(true);

    expect(parseQtyLuongInput("13,5")).toBe(135_000);
    expect(parseQtyLuongInput("13.5")).toBe(135_000);
    expect(parseQtyLuongInput("26,6667")).toBe(266_667);
    expect(parseQtyLuongInput("0")).toBeNull();
    expect(parseQtyLuongInput("-1")).toBeNull();
    expect(parseQtyLuongInput("1,12345")).toBeNull();
    expect(formatQtyLuongInput(135_000)).toBe("13,5");
    expect(formatQtyLuongInput(266_667)).toBe("26,6667");
  });

  it("tổng tiền bạc half up (266.667 × 1.535.603 / 10.000 = 40.949.465) và vàng không đổi", () => {
    expect(computeEntryTotal(266_667, 1_535_603, "silver")).toBe(40_949_465);
    expect(computeEntryTotal(5_000, 1_535_603, "silver")).toBe(767_802);
    expect(computeEntryTotal(2_100, 14_050_000)).toBe(29_505_000);
  });
});

describe("hãng tự nhảy khi đổi quy cách, chip chọn nhanh và CTA", () => {
  const quotes: PriceResult[] = [
    q("phuquy", "silver_1l", 1_538_000, 1_586_000),
    q("phuquy", "silver_1kg", 1_537_996, 1_585_996),
    q("btmc", "silver_1l", 1_517_000, 1_597_000),
    q("ancarat", "silver_10l", 1_511_000, 1_559_000),
    q("ancarat", "silver_1kg", 1_478_775, 1_535_603),
  ];

  it("tự nhảy hãng hỗ trợ quy cách khi đổi quy cách (mua và bán)", () => {
    // Từ Phú Quý 1 lượng sang 10 lượng (chỉ Ancarat bán) -> nhảy sang Ancarat
    expect(
      resolveSilverProviderForSpec({
        currentProvider: "phuquy",
        nextSpec: "silver_10l",
        mode: "mua",
        quotes,
        positions: [],
      }),
    ).toBe("ancarat");

    // Từ Ancarat 1 kg sang 1 lượng (Ancarat không bán) -> nhảy sang Phú Quý
    expect(
      resolveSilverProviderForSpec({
        currentProvider: "ancarat",
        nextSpec: "silver_1l",
        mode: "mua",
        quotes,
        positions: [],
      }),
    ).toBe("phuquy");

    // Khi bán: ưu tiên nhảy sang hãng đang giữ quy cách đó
    expect(
      resolveSilverProviderForSpec({
        currentProvider: "phuquy",
        nextSpec: "silver_1kg",
        mode: "ban",
        quotes,
        positions: [silverPos("ancarat", "silver_1kg", 266_667)],
      }),
    ).toBe("ancarat");
  });

  it("buildSilverShopOptions, quickChips, priceHint và CTA", () => {
    const buyShops = buildSilverShopOptions({
      mode: "mua",
      product: "silver_10l",
      selected: "ancarat",
      isEdit: false,
      quotes,
      positions: [],
    });
    expect(buyShops[0]?.note).toBe("Không bán loại này");
    expect(buyShops[0]?.disabled).toBe(true);
    expect(buyShops[2]?.disabled).toBe(false);

    const sellShops = buildSilverShopOptions({
      mode: "ban",
      product: "silver_1kg",
      selected: "ancarat",
      isEdit: false,
      quotes,
      positions: [silverPos("ancarat", "silver_1kg", 266_667)],
    });
    expect(sellShops[0]?.note).toBe("chưa giữ");
    expect(sellShops[0]?.disabled).toBe(true);
    expect(sellShops[2]?.note).toBe("giữ 1 thỏi");
    expect(sellShops[2]?.disabled).toBe(false);

    expect(
      silverQuickChips("silver_1kg", "mua", 266_667, 0).map((c) => c.label),
    ).toEqual(["1 thỏi", "2 thỏi", "3 thỏi", "5 thỏi"]);
    expect(
      silverQuickChips("silver_1l", "ban", 35_000, 35_000).map((c) => c.label),
    ).toEqual(["1", "2", "Tất cả 3,5"]);

    const hint = buildSilverPriceHint({
      mode: "mua",
      provider: "ancarat",
      product: "silver_1kg",
      quote: {
        provider: "ancarat",
        product: "silver_1kg",
        buy: 1_478_775,
        sell: 1_535_603,
        fetchedAt: "2026-12-01T05:30:00Z",
        stale: false,
      },
      currentPricePerLuong: 1_535_603,
    });
    expect(hint).toContain("≈ 40.949.465 ₫/thỏi");

    expect(
      buildSilverFormCta({
        isEdit: false,
        mode: "mua",
        product: "silver_1kg",
        qtyMilli: 266_667,
        availableHeldMilli: 0,
      }),
    ).toEqual({ label: "Lưu mua 1 thỏi", qtyValid: true });

    expect(
      buildSilverFormCta({
        isEdit: false,
        mode: "ban",
        product: "silver_1l",
        qtyMilli: 35_000,
        availableHeldMilli: 35_000,
      }),
    ).toEqual({ label: "Lưu bán 3,5 lượng", qtyValid: true });

    expect(defaultSilverQtyMilli("silver_1kg", "ban", 135_000)).toBe(135_000);
    expect(formatSilverHeldNote("silver_1kg", 266_667)).toBe(
      "Đang giữ 1 thỏi · 26,6667 lượng",
    );
  });
});
