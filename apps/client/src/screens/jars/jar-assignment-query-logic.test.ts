import { describe, expect, it } from "vitest";
import {
  flattenOpenJars,
  jarDetailTargets,
  mapJarAssignments,
  resolveJarAssignmentOptions,
} from "./jar-assignment-query-logic";

describe("chọn dữ liệu gán hũ", () => {
  it("mặc định tải cả mục tiêu và có thể giới hạn hũ chi tiêu", () => {
    expect(resolveJarAssignmentOptions("2026-12")).toEqual({
      month: "2026-12",
      includeGoalOverrides: true,
    });
    expect(
      resolveJarAssignmentOptions({
        month: "2026-12",
        includeGoalOverrides: false,
      }),
    ).toEqual({ month: "2026-12", includeGoalOverrides: false });
    const jars = [
      { kind: "spend", id: "s" },
      { kind: "goal", id: "g" },
    ];
    expect(jarDetailTargets(jars, false).map((jar) => jar.id)).toEqual(["s"]);
  });

  it("trải hũ con theo thứ tự dưới hũ mẹ", () => {
    type Node = { id: string; children: Node[] };
    const child: Node = { id: "g", children: [] };
    expect(
      flattenOpenJars([{ id: "s", children: [child] }]).map((jar) => jar.id),
    ).toEqual(["s", "g"]);
  });

  it("lập bản đồ danh mục và giao dịch override từ chi tiết hũ", () => {
    const maps = mapJarAssignments([
      undefined,
      {
        id: "s",
        categoryIds: ["c"],
        transactions: [
          { id: "t1", overridden: true },
          { id: "t2", overridden: false },
        ],
      },
    ]);
    expect([...maps.categoryJarMap]).toEqual([["c", "s"]]);
    expect([...maps.txOverrideMap]).toEqual([["t1", "s"]]);
  });
});
