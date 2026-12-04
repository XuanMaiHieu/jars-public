import { describe, expect, it } from "vitest";
import type { JarBillRecord } from "./jar-plan-codecs";
import { repointJarBills } from "./repoint-jar-bills";
import type { ReconcileEntry } from "./sync-types";

const OLD = "2026-12-01T00:00:00.000Z";
const NOW = "2026-12-02T00:00:00.000Z";
const LOSER = "cat-loser";
const WINNER = "cat-winner";

function bill(over: Partial<JarBillRecord>): JarBillRecord {
  return {
    id: "b1",
    jarId: "j1",
    name: "Google One",
    amount: 135_000,
    dueDay: 5,
    categoryId: LOSER,
    startMonth: "2026-12",
    endMonth: null,
    sortOrder: 0,
    updatedAt: OLD,
    deletedAt: null,
    origin: "web",
    ...over,
  };
}

function entries(
  ...bills: JarBillRecord[]
): Map<string, ReconcileEntry<JarBillRecord, never>> {
  return new Map(
    bills.map((b) => [
      b.id,
      {
        id: b.id,
        local: b,
        remote: undefined,
        malformedRowIndex: undefined,
        final: b,
        fixup: undefined,
        tie: false,
      },
    ]),
  );
}

const redirect = new Map([[LOSER, WINNER]]);

describe("bước 5b: trỏ lại danh mục của khoản cố định", () => {
  it("khoản còn sống trỏ danh mục thua → sang danh mục thắng, updated_at mới", () => {
    const map = entries(bill({}));
    repointJarBills(map, redirect, NOW);
    const f = map.get("b1")?.final;
    expect(f?.categoryId).toBe(WINNER);
    expect((f?.updatedAt ?? "") > OLD).toBe(true);
  });

  it("khoản đã xoá mềm không bị đụng", () => {
    const deleted = bill({ deletedAt: OLD });
    const map = entries(deleted);
    repointJarBills(map, redirect, NOW);
    expect(map.get("b1")?.final).toEqual(deleted);
  });

  it("khoản không có danh mục hoặc danh mục không bị gộp giữ nguyên", () => {
    const none = bill({ id: "b2", categoryId: null });
    const other = bill({ id: "b3", categoryId: "cat-other" });
    const map = entries(none, other);
    repointJarBills(map, redirect, NOW);
    expect(map.get("b2")?.final).toEqual(none);
    expect(map.get("b3")?.final).toEqual(other);
  });

  it("chạy lần hai không đổi gì (idempotent)", () => {
    const map = entries(bill({}));
    repointJarBills(map, redirect, NOW);
    const once = map.get("b1")?.final;
    repointJarBills(map, redirect, NOW);
    expect(map.get("b1")?.final).toBe(once);
  });
});
