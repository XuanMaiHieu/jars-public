import type { AllocationPreview } from "@jars/core";
import { describe, expect, it } from "vitest";
import type { SplitDisplayRow } from "./income-split-logic";
import {
  visibleAllocationLines,
  visibleOpenAllocationLines,
  visibleSplitRows,
} from "./jar-allocation-visible-logic";

describe("visibleAllocationLines", () => {
  it("ẩn mục tiêu đã đủ có dòng 0 đồng", () => {
    const preview: AllocationPreview = {
      amount: 200_000,
      ruleId: null,
      lines: [
        { jarId: "enough", amount: 0 },
        { jarId: "spend", amount: 200_000 },
      ],
      shortfalls: [],
      goalInputs: [],
    };
    expect(visibleAllocationLines(preview)).toEqual([
      { jarId: "spend", amount: 200_000 },
    ]);
  });

  it("chỉ lấy dòng khác 0 thuộc hũ còn mở", () => {
    const preview: AllocationPreview = {
      amount: 200_000,
      ruleId: null,
      lines: [
        { jarId: "closed", amount: 50_000 },
        { jarId: "open", amount: 150_000 },
      ],
      shortfalls: [],
      goalInputs: [],
    };
    expect(
      visibleOpenAllocationLines(preview, new Map([["open", true]])),
    ).toEqual([{ jarId: "open", amount: 150_000 }]);
  });

  it("giữ dòng 0 đồng đã sửa và dòng còn thiếu", () => {
    const base: SplitDisplayRow = {
      jarId: "a",
      name: "A",
      icon: null,
      color: null,
      amount: 0,
      defaultAmount: 0,
      tag: "",
      isRemainder: false,
      editable: true,
      edited: false,
      note: null,
      lack: 0,
    };
    expect(
      visibleSplitRows([
        base,
        { ...base, jarId: "edited", edited: true },
        { ...base, jarId: "missing", lack: 10 },
      ]).map((row) => row.jarId),
    ).toEqual(["edited", "missing"]);
  });
});
