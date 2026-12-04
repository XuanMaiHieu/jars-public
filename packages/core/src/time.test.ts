import { describe, expect, it, vi } from "vitest";
import {
  addMonths,
  formatVnDate,
  monthOf,
  monthRange,
  nowIso,
  parseLegacyDate,
  toVnIso,
} from "./time";

describe("time helpers", () => {
  it("nowIso returns UTC ISO string with milliseconds", () => {
    const iso = nowIso();
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it("toVnIso converts UTC or offset ISO to +07:00 format", () => {
    expect(toVnIso("2026-10-31T17:30:00Z")).toBe("2026-11-01T00:30:00+07:00");
    expect(toVnIso("2026-11-14T01:56:00.456Z")).toBe(
      "2026-11-14T08:56:00+07:00",
    );
    expect(toVnIso("2026-11-14T08:56:00+07:00")).toBe(
      "2026-11-14T08:56:00+07:00",
    );
  });

  it("monthOf computes month in Vietnam timezone including month boundaries", () => {
    expect(monthOf("2026-10-31T17:30:00Z")).toBe("2026-11");
    expect(monthOf("2026-10-31T16:59:59Z")).toBe("2026-10");
    expect(monthOf("2026-10-31T17:00:00Z")).toBe("2026-11");
    expect(monthOf("2026-12-31T16:59:59Z")).toBe("2026-12");
    expect(monthOf("2026-12-31T17:00:00Z")).toBe("2027-01");
    expect(monthOf("2026-11-01T00:30:00+09:00")).toBe("2026-10");
  });

  it("addMonths shifts months across year boundaries", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-05", 0)).toBe("2026-05");
    expect(addMonths("2026-03", -15)).toBe("2024-12");
  });

  it("monthRange returns [start, end) in +07:00 and aligns with monthOf for all months of 2026", () => {
    expect(monthRange("2026-11")).toEqual({
      start: "2026-11-01T00:00:00+07:00",
      end: "2026-12-01T00:00:00+07:00",
    });
    expect(monthRange("2026-12")).toEqual({
      start: "2026-12-01T00:00:00+07:00",
      end: "2027-01-01T00:00:00+07:00",
    });

    for (let m = 1; m <= 12; m++) {
      const monthStr = `2026-${String(m).padStart(2, "0")}`;
      const range = monthRange(monthStr);
      expect(monthOf(range.start)).toBe(monthStr);
      expect(monthOf(range.end)).toBe(addMonths(monthStr, 1));
    }
  });

  it("parseLegacyDate parses valid legacy strings and rejects invalid dates", () => {
    expect(parseLegacyDate("08:56 14/11/26")).toBe("2026-11-14T08:56:00+07:00");
    expect(parseLegacyDate("00:00 1/11/26")).toBe("2026-11-01T00:00:00+07:00");
    expect(parseLegacyDate("12:30 29/2/28")).toBe("2028-02-29T12:30:00+07:00");

    expect(() => parseLegacyDate("12:30 29/2/26")).toThrow();
    expect(() => parseLegacyDate("08:00 31/2/26")).toThrow();
    expect(() => parseLegacyDate("08:00 31/4/26")).toThrow();
    expect(() => parseLegacyDate("24:00 14/11/26")).toThrow();
    expect(() => parseLegacyDate("08:60 14/11/26")).toThrow();
    expect(() => parseLegacyDate("2026-11-14")).toThrow();
  });

  it("formatVnDate formats day-header, time, and short styles", () => {
    const satIso = "2026-11-14T08:56:00+07:00";
    expect(formatVnDate(satIso, "day-header")).toBe("Thứ Bảy, 14/11");
    expect(formatVnDate(satIso, "time")).toBe("08:56");
    expect(formatVnDate(satIso, "short")).toBe("14/11/2026");

    const sunIso = "2026-11-01T00:00:00+07:00";
    expect(formatVnDate(sunIso, "day-header")).toBe("Chủ Nhật, 01/11");
    expect(formatVnDate(sunIso, "time")).toBe("00:00");
    expect(formatVnDate(sunIso, "short")).toBe("01/11/2026");

    const leapValid = "2028-02-29T15:05:00+07:00";
    expect(formatVnDate(leapValid, "short")).toBe("29/02/2028");
    expect(formatVnDate(leapValid, "day-header")).toBe("Thứ Ba, 29/02");

    expect(() => formatVnDate("2026-02-29T00:00:00+07:00", "short")).toThrow();
  });

  it("produces identical results when TZ is set to America/New_York", () => {
    vi.stubEnv("TZ", "America/New_York");
    try {
      expect(toVnIso("2026-10-31T17:30:00Z")).toBe("2026-11-01T00:30:00+07:00");
      expect(monthOf("2026-10-31T16:59:59Z")).toBe("2026-10");
      expect(monthOf("2026-10-31T17:00:00Z")).toBe("2026-11");
      expect(parseLegacyDate("08:56 14/11/26")).toBe(
        "2026-11-14T08:56:00+07:00",
      );
      expect(formatVnDate("2026-10-31T17:30:00Z", "day-header")).toBe(
        "Chủ Nhật, 01/11",
      );
      expect(formatVnDate("2026-10-31T17:30:00Z", "time")).toBe("00:30");
      expect(formatVnDate("2026-10-31T17:30:00Z", "short")).toBe("01/11/2026");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
