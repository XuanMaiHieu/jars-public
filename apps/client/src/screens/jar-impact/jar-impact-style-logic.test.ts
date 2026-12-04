import { describe, expect, it } from "vitest";
import { tint } from "../jars/jar-shared";
import { jarImpactBorderColor } from "./jar-impact-style-logic";

const palette = { warn: "#FF0000", acc: "#00FF00", bd: "#0000FF" };

describe("viền chip tác động hũ", () => {
  it("ưu tiên cảnh báo âm hơn trạng thái mục tiêu", () => {
    expect(
      jarImpactBorderColor(
        { showNegNote: true, goalChipText: "Mục tiêu" },
        palette,
      ),
    ).toBe(tint(palette.warn, 0.4));
  });
  it("tô màu nhấn cho mục tiêu và viền thường cho hũ chi tiêu", () => {
    expect(
      jarImpactBorderColor(
        { showNegNote: false, goalChipText: "Mục tiêu" },
        palette,
      ),
    ).toBe(palette.acc);
    expect(
      jarImpactBorderColor({ showNegNote: false, goalChipText: null }, palette),
    ).toBe(palette.bd);
  });
});
