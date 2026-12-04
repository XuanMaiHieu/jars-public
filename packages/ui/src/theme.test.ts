import { describe, expect, it } from "vitest";
import { isThemePreference, resolveThemeMode } from "./theme";

describe("resolveThemeMode", () => {
  it("defaults to dark", () => {
    expect(resolveThemeMode()).toBe("dark");
  });
  it("returns explicit modes untouched", () => {
    expect(resolveThemeMode("dark", "light")).toBe("dark");
    expect(resolveThemeMode("light", "dark")).toBe("light");
  });
  it("follows the system scheme for `system`, falling back to dark", () => {
    expect(resolveThemeMode("system", "light")).toBe("light");
    expect(resolveThemeMode("system", "dark")).toBe("dark");
    expect(resolveThemeMode("system", null)).toBe("dark");
    expect(resolveThemeMode("system")).toBe("dark");
  });
  it("validates stored preferences", () => {
    expect(isThemePreference("system")).toBe(true);
    expect(isThemePreference("blue")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });
});
