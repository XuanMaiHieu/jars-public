import { describe, expect, it } from "vitest";
import { DEFAULT_FONT_FAMILY, DEFAULT_THEME, resolveThemeMode } from "./index";

describe("@jars/ui", () => {
  it("defaults to dark theme and Nunito font", () => {
    expect(DEFAULT_THEME).toBe("dark");
    expect(DEFAULT_FONT_FAMILY).toBe("Nunito");
    expect(resolveThemeMode()).toBe("dark");
    expect(resolveThemeMode("light")).toBe("light");
  });
});
