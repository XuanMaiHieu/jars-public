import { describe, expect, it } from "vitest";
import { buildSubline } from "./subline";

describe("buildSubline", () => {
  it("joins note and time with a middle dot", () => {
    expect(buildSubline("Monster", "08:56")).toBe("Monster · 08:56");
  });

  it("shows only the time when the note is empty, blank or missing", () => {
    expect(buildSubline("", "08:38")).toBe("08:38");
    expect(buildSubline("   ", "08:38")).toBe("08:38");
    expect(buildSubline(null, "08:38")).toBe("08:38");
    expect(buildSubline(undefined, "08:38")).toBe("08:38");
  });

  it("trims the note", () => {
    expect(buildSubline("  Mẹ về quê ", "19:11")).toBe("Mẹ về quê · 19:11");
  });
});
