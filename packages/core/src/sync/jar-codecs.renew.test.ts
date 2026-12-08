import { describe, expect, it } from "vitest";
import {
  decodeJarRow,
  encodeJarRow,
  type JarRecord,
  jarContentEqual,
} from "./jar-codecs";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const U = "2026-12-02T05:00:00.123Z";

const RECURRING: JarRecord = {
  id: id(4),
  name: "Bảo hiểm năm",
  icon: null,
  color: null,
  kind: "goal",
  parentId: id(2),
  startDate: "2026-01-01",
  target: 12_000_000,
  deadline: "2026-08-31",
  feedBps: null,
  feedMonthly: 1_000_000,
  renewMonths: 12,
  cycleStart: "2026-01-01",
  monthlyLimit: null,
  status: "active",
  sortOrder: 0,
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};

/** Index of a machine column in the encoded row (3 display columns first). */
const RENEW_CELL = 3 + 16;
const ANCHOR_CELL = 3 + 17;

describe("jar codec: mục tiêu định kỳ (ADR 25)", () => {
  it("mã hoá rồi giải mã giữ nguyên renew_months và cycle_start", () => {
    const row = encodeJarRow(RECURRING);
    expect(row[RENEW_CELL]).toBe(12);
    expect(row[ANCHOR_CELL]).toBe("2026-01-01");
    const decoded = decodeJarRow(row);
    expect(decoded).toEqual({ kind: "ok", record: RECURRING });
  });

  it("khác renew_months hoặc cycle_start là khác nội dung", () => {
    expect(jarContentEqual(RECURRING, { ...RECURRING, renewMonths: 6 })).toBe(
      false,
    );
    expect(
      jarContentEqual(RECURRING, { ...RECURRING, cycleStart: "2026-09-01" }),
    ).toBe(false);
  });

  it("thiếu 2 cột (dòng cũ trước 0007) đọc thành null", () => {
    const row = encodeJarRow(RECURRING).slice(0, RENEW_CELL);
    const decoded = decodeJarRow(row);
    expect(decoded.kind).toBe("ok");
    if (decoded.kind === "ok") {
      expect(decoded.record.renewMonths).toBeNull();
      expect(decoded.record.cycleStart).toBeNull();
    }
  });

  it("từ chối renew_months ngoài 1–36 và mốc sau hạn", () => {
    const bad = (patch: Partial<JarRecord>) =>
      decodeJarRow(encodeJarRow({ ...RECURRING, ...patch })).kind;
    expect(bad({ renewMonths: 0 })).toBe("malformed");
    expect(bad({ renewMonths: 37 })).toBe("malformed");
    expect(bad({ cycleStart: "2026-09-01" })).toBe("malformed");
    expect(bad({ cycleStart: "2025-12-31" })).toBe("malformed");
  });

  it("hũ không phải mục tiêu không được có renew_months", () => {
    const spend: JarRecord = {
      ...RECURRING,
      kind: "spend",
      parentId: null,
      target: null,
      deadline: null,
      feedMonthly: null,
      cycleStart: null,
    };
    expect(decodeJarRow(encodeJarRow(spend)).kind).toBe("malformed");
  });

  it("mã hoá/giải mã monthly_limit trên hũ spend và từ chối giá trị sai", () => {
    const spend: JarRecord = {
      ...RECURRING,
      kind: "spend",
      parentId: null,
      target: null,
      deadline: null,
      feedMonthly: null,
      renewMonths: null,
      cycleStart: null,
      monthlyLimit: 4_000_000,
    };
    const row = encodeJarRow(spend);
    expect(decodeJarRow(row)).toEqual({ kind: "ok", record: spend });
    expect(jarContentEqual(spend, { ...spend, monthlyLimit: 5_000_000 })).toBe(
      false,
    );
    expect(decodeJarRow(encodeJarRow({ ...spend, monthlyLimit: 0 })).kind).toBe(
      "malformed",
    );
    expect(
      decodeJarRow(encodeJarRow({ ...RECURRING, monthlyLimit: 2_000_000 }))
        .kind,
    ).toBe("malformed");
  });
});
