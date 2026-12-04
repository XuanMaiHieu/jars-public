import type { CheckpointListItem } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  adjustmentLine,
  appBalanceOfCheckpoint,
  buildHeadline,
  buildOpeningRow,
  canCheckpoint,
  checkpointSubline,
  clampAt,
  defaultExpression,
  diffInfo,
  firstCheckpointAt,
  openingShort,
  previousCheckpointText,
  resolveAmount,
  type SummaryBalanceFields,
  staleTransactionNotice,
} from "./balance-logic";

const base: SummaryBalanceFields = {
  income: 13_083_000,
  expense: 8_889_667,
  opening: null,
  closing: 138_331_257,
  adjustments: 0,
  projected: false,
  startCheckpoint: { at: "2026-11-01T00:00:00+07:00", amount: 134_137_924 },
};

function cp(
  id: string,
  at: string,
  amount = 1,
  adjustment: number | null = null,
) {
  return { id, at, amount, adjustment } as unknown as CheckpointListItem;
}

describe("buildHeadline", () => {
  it("tháng hiện tại / đã qua / dự kiến / chưa có số dư", () => {
    expect(buildHeadline("2026-11", "2026-11", base)).toMatchObject({
      label: "Số dư hiện tại",
      value: 138_331_257,
      projected: false,
    });
    expect(buildHeadline("2026-11", "2026-12", base).label).toBe(
      "Số dư cuối tháng",
    );
    expect(
      buildHeadline("2026-12", "2026-11", { ...base, projected: true }),
    ).toMatchObject({ label: "Số dư cuối tháng", projected: true });
    expect(
      buildHeadline("2026-10", "2026-11", {
        ...base,
        closing: null,
        income: 0,
        expense: 100,
      }),
    ).toMatchObject({
      label: "Thu − chi tháng này",
      value: -100,
      signed: true,
      negative: true,
    });
  });
  it("số dư âm", () => {
    expect(
      buildHeadline("2026-11", "2026-11", { ...base, closing: -5 }).negative,
    ).toBe(true);
  });
});

describe("buildOpeningRow", () => {
  it("opening khác null", () => {
    expect(
      buildOpeningRow("2026-12", { ...base, opening: 138_331_257 }, null),
    ).toMatchObject({
      label: "Đầu tháng · chuyển từ T11",
      value: "138.331.257",
    });
  });
  it("T1 chuyển từ T12", () => {
    expect(
      buildOpeningRow("2027-01", { ...base, opening: 1 }, null).label,
    ).toBe("Đầu tháng · chuyển từ T12");
  });
  it("startCheckpoint", () => {
    expect(
      buildOpeningRow("2026-11", base, "2026-11-01T00:00:00+07:00"),
    ).toMatchObject({
      label: "Đầu tháng · chốt 01/11",
      value: "134.137.924",
    });
  });
  it("lần chốt đầu nằm ở tháng sau", () => {
    expect(
      buildOpeningRow(
        "2026-10",
        { ...base, closing: null, startCheckpoint: null },
        "2026-11-01T00:00:00+07:00",
      ),
    ).toMatchObject({
      label: "Chưa có số dư",
      value: "Bắt đầu từ lần chốt 01/11",
      icon: "info",
    });
  });
  it("chưa từng chốt", () => {
    expect(
      buildOpeningRow(
        "2026-11",
        { ...base, closing: null, startCheckpoint: null },
        null,
      ),
    ).toMatchObject({ label: "Chưa có số dư", value: null });
  });
});

describe("tiện ích thẻ", () => {
  it("firstCheckpointAt lấy sớm nhất", () => {
    expect(firstCheckpointAt([])).toBeNull();
    expect(
      firstCheckpointAt([
        cp("a", "2026-11-10T10:00:00+07:00"),
        cp("b", "2026-11-01T00:00:00+07:00"),
      ]),
    ).toBe("2026-11-01T00:00:00+07:00");
  });
  it("adjustmentLine", () => {
    expect(adjustmentLine(0)).toBeNull();
    expect(adjustmentLine(-5000)).toBe("Điều chỉnh khi chốt −5.000 ₫");
    expect(adjustmentLine(2000)).toBe("Điều chỉnh khi chốt +2.000 ₫");
  });
  it("canCheckpoint chỉ tháng hiện tại", () => {
    expect(canCheckpoint("2026-11", "2026-11")).toBe(true);
    expect(canCheckpoint("2026-10", "2026-11")).toBe(false);
    expect(canCheckpoint("2026-12", "2026-11")).toBe(false);
  });
  it("openingShort", () => {
    expect(openingShort(base)).toBe("đầu tháng 134.137.924");
    expect(openingShort({ ...base, opening: 5 })).toBe("đầu tháng 5");
    expect(openingShort({ ...base, startCheckpoint: null })).toBeNull();
  });
});

describe("checkpointSubline", () => {
  it("các trường hợp", () => {
    expect(checkpointSubline(null, "00:00")).toBe("Bắt đầu tính số dư · 00:00");
    expect(checkpointSubline(1_668_743, "22:41")).toBe(
      "Điều chỉnh +1.668.743 · 22:41",
    );
    expect(checkpointSubline(-3000, "08:00")).toBe("Điều chỉnh −3.000 · 08:00");
    expect(checkpointSubline(0, "08:00")).toBe("Khớp số app tính · 08:00");
  });
});

describe("sheet", () => {
  it("defaultExpression", () => {
    expect(defaultExpression(138_331_257)).toBe("138331257");
    expect(defaultExpression(null)).toBe("0");
    expect(defaultExpression(-10)).toBe("0");
    expect(defaultExpression(0)).toBe("0");
  });
  it("resolveAmount: lấy kết quả biểu thức", () => {
    expect(resolveAmount({ ok: true, value: 500 }, null)).toEqual({
      ok: true,
      value: 500,
    });
  });
  it("resolveAmount: biểu thức không hợp lệ thì không chốt được", () => {
    expect(resolveAmount({ ok: false, reason: "negative" }, null)).toEqual({
      ok: false,
      reason: "negative",
    });
  });
  it("resolveAmount: sửa chưa chạm phím giữ số gốc, kể cả âm", () => {
    expect(resolveAmount({ ok: true, value: 0 }, -250)).toEqual({
      ok: true,
      value: -250,
    });
    expect(resolveAmount({ ok: false, reason: "x" }, 100)).toEqual({
      ok: true,
      value: 100,
    });
  });
  it("diffInfo", () => {
    expect(diffInfo(140_000_000, 138_331_257)).toEqual({
      text: "Chênh lệch +1.668.743 ₫ sẽ được ghi lại",
      tone: "info",
      diff: 1_668_743,
    });
    expect(diffInfo(100, 150).text).toBe("Chênh lệch −50 ₫ sẽ được ghi lại");
    expect(diffInfo(150, 150)).toMatchObject({
      text: "Khớp với số app đang tính",
      tone: "ok",
    });
    expect(diffInfo(150, null).diff).toBeNull();
  });
  it("clampAt chặn tương lai", () => {
    const now = "2026-11-17T10:00:00+07:00";
    expect(clampAt("2026-11-18T09:00:00+07:00", now)).toBe(now);
    expect(clampAt("2026-11-17T10:00:00+07:00", now)).toBe(now);
    expect(clampAt("2026-11-16T09:00:00+07:00", now)).toBe(
      "2026-11-16T09:00:00+07:00",
    );
    // so sánh theo thời điểm, không theo chuỗi (UTC vs +07:00)
    expect(clampAt("2026-11-17T03:30:00Z", now)).toBe(now);
  });
  it("previousCheckpointText", () => {
    const list = [
      cp("b", "2026-11-10T10:00:00+07:00", 140_000_000),
      cp("a", "2026-11-01T00:00:00+07:00", 134_137_924),
    ];
    expect(previousCheckpointText(list, "2026-11-17T10:00:00+07:00")).toBe(
      "Lần chốt trước: 10/11/2026 · 140.000.000 ₫",
    );
    expect(previousCheckpointText(list, "2026-11-17T10:00:00+07:00", "b")).toBe(
      "Lần chốt trước: 01/11/2026 · 134.137.924 ₫",
    );
    expect(
      previousCheckpointText(list, "2026-11-01T00:00:00+07:00"),
    ).toBeNull();
    expect(
      previousCheckpointText(undefined, "2026-11-17T10:00:00+07:00"),
    ).toBeNull();
  });
  it("appBalanceOfCheckpoint", () => {
    expect(appBalanceOfCheckpoint({ amount: 140, adjustment: 10 })).toBe(130);
    expect(
      appBalanceOfCheckpoint({ amount: 140, adjustment: null }),
    ).toBeNull();
  });
});

describe("staleTransactionNotice", () => {
  const cps = [
    cp("a", "2026-11-01T00:00:00+07:00"),
    cp("b", "2026-11-10T12:00:00+07:00"),
  ];
  it("trước lần chốt mới nhất → nhắc", () => {
    expect(staleTransactionNotice(["2026-11-05T09:00:00+07:00"], cps)).toBe(
      "Giao dịch trước lần chốt 10/11 nên không làm đổi số dư",
    );
  });
  it("đúng thời điểm chốt tính là trước", () => {
    expect(
      staleTransactionNotice(["2026-11-10T12:00:00+07:00"], cps),
    ).not.toBeNull();
  });
  it("sau lần chốt → không nhắc", () => {
    expect(
      staleTransactionNotice(["2026-11-10T12:00:01+07:00"], cps),
    ).toBeNull();
  });
  it("sửa ngày: chỉ cần thời điểm cũ hoặc mới trước lần chốt", () => {
    expect(
      staleTransactionNotice(
        ["2026-11-12T00:00:00+07:00", "2026-11-02T00:00:00+07:00"],
        cps,
      ),
    ).not.toBeNull();
  });
  it("chưa có lần chốt → không nhắc", () => {
    expect(
      staleTransactionNotice(["2026-11-01T00:00:00+07:00"], []),
    ).toBeNull();
  });
});
