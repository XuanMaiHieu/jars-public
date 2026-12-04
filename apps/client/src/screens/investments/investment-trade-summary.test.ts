import { describe, expect, it } from "vitest";
import { buildTradeSummary } from "./investment-trade-summary";

describe("buildTradeSummary", () => {
  it("buildTradeSummary tính chính xác vốn TB sau cho mua, bán và sửa tăng/giảm (round half up)", () => {
    const pos = {
      product: "ring" as const,
      provider: "phuquy" as const,
      heldMilli: 4000,
      cost: 54_300_000,
      avgCostPerChi: 13_575_000,
    };

    // Mua thêm 2,1 chỉ giá 14.050.000 (= 29.505.000): cost=83.805.000 / 6,1 chỉ = 13.738.524,59 → 13.738.525
    const buySummary = buildTradeSummary(pos, "mua", 2100, 29_505_000, null, {
      unitPrice: 14_050_000,
      savingJar: { name: "Tăng trưởng", balance: 46_150_000 },
    });
    expect(buySummary.totalSignedText).toBe("−29.505.000");
    expect(buySummary.facts[0]).toMatchObject({
      from: "4 chỉ",
      to: "6,1 chỉ",
    });
    expect(buySummary.facts[1]).toMatchObject({
      from: "13.575.000",
      to: "13.738.525",
    });

    // Bán 1,3 chỉ giá 13.650.000 (= 17.745.000)
    const sellSummary = buildTradeSummary(pos, "ban", 1300, 17_745_000, null, {
      unitPrice: 13_650_000,
    });
    expect(sellSummary.totalSignedText).toBe("+17.745.000");
    expect(sellSummary.totalColor).toBe("inc");
    expect(sellSummary.facts[0]?.to).toBe("2,7 chỉ");
    expect(sellSummary.facts[2]?.key).toBe("Lãi/lỗ chốt");
    expect(sellSummary.facts[2]?.from).toBe("+97.500");

    // Sửa lần mua 1 chỉ 14.050.000 → tăng lên 1,5 chỉ 21.075.000
    const editUp = buildTradeSummary(
      pos,
      "mua",
      1500,
      21_075_000,
      {
        id: "e1",
        kind: "buy",
        qtyMilli: 1000,
        amount: 14_050_000,
        occurredAt: "2026-11-10T09:00:00+07:00",
      },
      { unitPrice: 14_050_000 },
    );
    expect(editUp.facts[0]).toMatchObject({ from: "4 chỉ", to: "4,5 chỉ" });
    expect(editUp.facts[1]).toMatchObject({
      from: "13.575.000",
      to: "13.627.778",
    });

    // Sửa lần mua 1 chỉ → giảm xuống 0,5 chỉ 7.025.000
    const editDown = buildTradeSummary(
      pos,
      "mua",
      500,
      7_025_000,
      {
        id: "e1",
        kind: "buy",
        qtyMilli: 1000,
        amount: 14_050_000,
        occurredAt: "2026-11-10T09:00:00+07:00",
      },
      { unitPrice: 14_050_000 },
    );
    expect(editDown.facts[0]).toMatchObject({ from: "4 chỉ", to: "3,5 chỉ" });
    expect(editDown.facts[1]).toMatchObject({
      from: "13.575.000",
      to: "13.507.143",
    });
  });

  it("buildTradeSummary tính đúng cho bạc theo lượng và thỏi", () => {
    const silverPos = {
      product: "silver_1kg" as const,
      provider: "ancarat" as const,
      heldMilli: 266_667,
      cost: 40_949_465,
      avgCostPerChi: 153_560,
      avgCostPerUnit: 1_535_603,
    };
    const sum = buildTradeSummary(silverPos, "mua", 266_667, 40_949_465, null, {
      unitPrice: 1_535_603,
    });
    expect(sum.facts[0]).toMatchObject({ from: "1 thỏi", to: "2 thỏi" });
    expect(sum.facts[1]?.key).toBe("Vốn TB / lượng");
    expect(sum.facts[1]?.from).toBe("1.535.603");
  });
});
