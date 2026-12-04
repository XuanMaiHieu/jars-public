import { describe, expect, it } from "vitest";
import {
  COLOR_TOKEN_NAMES,
  colors,
  colorTokenToKebab,
  getColors,
  tailwindColorMap,
  themeCssVars,
} from "./tokens";

describe("tokens", () => {
  it("has the same token set in dark and light, all hex", () => {
    for (const mode of ["dark", "light"] as const) {
      expect(Object.keys(colors[mode]).sort()).toEqual(
        [...COLOR_TOKEN_NAMES].sort(),
      );
      for (const v of Object.values(colors[mode]))
        expect(v).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("matches the canvas values", () => {
    expect(getColors("dark").bg).toBe("#0D1015");
    expect(getColors("dark").acc).toBe("#F5B83D");
    expect(getColors("light").bg).toBe("#F4F5F8");
    expect(getColors("light").exp).toBe("#C2392A");
  });

  it("có token warn (ngân sách sắp chạm / tiêu nhanh), khác err và ok", () => {
    expect(getColors("dark").warn).toBe("#FF9447");
    expect(getColors("light").warn).toBe("#A65200");
    for (const mode of ["dark", "light"] as const) {
      expect(colors[mode].warn).not.toBe(colors[mode].err);
      expect(colors[mode].warn).not.toBe(colors[mode].ok);
    }
    expect(themeCssVars("dark")["--warn"]).toBe("#FF9447");
    expect(tailwindColorMap().warn).toBe("var(--warn)");
  });

  it("có token grid, gold, cash cho biểu đồ Đầu tư", () => {
    expect(getColors("dark").grid).toBe("#222833");
    expect(getColors("dark").gold).toBe("#E9C46A");
    expect(getColors("dark").cash).toBe("#67D4F0");
    expect(getColors("light").grid).toBe("#E6E9EF");
    expect(getColors("light").gold).toBe("#A87A12");
    expect(getColors("light").cash).toBe("#0E7FA0");
    expect(themeCssVars("dark")["--gold"]).toBe("#E9C46A");
    expect(themeCssVars("light")["--cash"]).toBe("#0E7FA0");
    expect(tailwindColorMap().gold).toBe("var(--gold)");
    expect(tailwindColorMap().cash).toBe("var(--cash)");
    expect(tailwindColorMap().grid).toBe("var(--grid)");
  });

  it("có token silver cho lớp Bạc", () => {
    expect(getColors("dark").silver).toBe("#B9C3D3");
    expect(getColors("light").silver).toBe("#66758C");
    expect(themeCssVars("dark")["--silver"]).toBe("#B9C3D3");
    expect(tailwindColorMap().silver).toBe("var(--silver)");
  });

  it("converts token names to kebab and builds css vars", () => {
    expect(colorTokenToKebab("accTx")).toBe("acc-tx");
    expect(colorTokenToKebab("bg")).toBe("bg");
    const vars = themeCssVars("light");
    expect(vars["--acc-tx"]).toBe("#FFFFFF");
    expect(Object.keys(vars)).toHaveLength(COLOR_TOKEN_NAMES.length);
    expect(tailwindColorMap()["acc-tx"]).toBe("var(--acc-tx)");
  });
});
