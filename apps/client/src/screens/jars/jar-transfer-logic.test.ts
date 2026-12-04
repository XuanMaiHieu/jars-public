import type { JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import { buildTransferPreview } from "./jar-transfer-logic";

function jar(id: string, name: string, balance: number): JarView {
  return {
    id,
    name,
    icon: "savings",
    color: "#67D4F0",
    kind: "spend",
    parentId: null,
    startDate: "2026-11-30",
    target: null,
    deadline: null,
    feedBps: null,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-11-30T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance,
    monthIn: 0,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
  };
}

describe("jar-transfer-logic", () => {
  it("computes before/after balances and quick fill chip when destination is negative", () => {
    const dp = jar("dp", "Dự phòng", 41_150_000);
    const ty = jar("ty", "Thiết yếu", -185_000);
    const p = buildTransferPreview({ fromJar: dp, toJar: ty, amount: 185_000 });
    expect(p.error).toBeNull();
    expect(p.fromAfter).toBe(40_965_000);
    expect(p.toAfter).toBe(0);
    expect(p.quickOptions[0]).toEqual({
      amount: 185_000,
      label: "Bù đủ 185.000",
    });
  });

  it("rejects same jar or non-positive amount", () => {
    const dp = jar("dp", "Dự phòng", 40_000_000);
    expect(
      buildTransferPreview({ fromJar: dp, toJar: dp, amount: 100_000 }).error,
    ).toContain("khác nhau");
    expect(
      buildTransferPreview({
        fromJar: dp,
        toJar: jar("ty", "Thiết yếu", 0),
        amount: 0,
      }).error,
    ).toContain("lớn hơn 0");
  });
});
