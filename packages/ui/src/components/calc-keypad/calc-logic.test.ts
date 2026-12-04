import { describe, expect, it } from "vitest";
import {
  applyCalcKey,
  type CalcKey,
  calcKeyFromKeyboard,
  evaluateExpression,
  formatExpression,
  hasOperator,
  sanitizeExpression,
  tokenize,
} from "./calc-logic";

function press(start: string, ...keys: CalcKey[]): string {
  return keys.reduce((e, k) => applyCalcKey(e, k), start);
}

function value(expr: string): number | string {
  const r = evaluateExpression(expr);
  return r.ok ? r.value : r.reason;
}

describe("applyCalcKey: chữ số", () => {
  it("thay số 0 ban đầu và nối tiếp", () => {
    expect(press("0", "2", "8", "0", "0", "0")).toBe("28000");
  });
  it("000 bỏ qua khi rỗng, nối khi đã có số", () => {
    expect(press("0", "000")).toBe("0");
    expect(press("0", "0", "0")).toBe("0");
    expect(press("28", "000")).toBe("28000");
  });
  it("không có số 0 đứng đầu ở số sau phép tính", () => {
    expect(press("5", "+", "0", "7")).toBe("5+7");
    expect(press("5", "+", "000", "3")).toBe("5+3");
  });
  it("mỗi số tối đa 12 chữ số, vượt thì bỏ qua", () => {
    const full = "9".repeat(12);
    expect(press(full, "1")).toBe(full);
    expect(press("1".repeat(11), "000")).toBe("1".repeat(11));
    expect(press(`${full}+`, "1")).toBe(`${full}+1`);
  });
});

describe("applyCalcKey: phép tính và xoá lùi", () => {
  it("phép tính đầu biểu thức bị bỏ qua", () => {
    expect(press("0", "+")).toBe("0");
    expect(press("0", "*")).toBe("0");
  });
  it("hai phép liền nhau: phép sau thay phép trước", () => {
    expect(press("5", "+", "-")).toBe("5-");
    expect(press("5", "+", "*", "/")).toBe("5/");
  });
  it("⌫ xoá từng ký tự, kể cả phép tính, hết thì về 0", () => {
    expect(press("28000+15", "backspace")).toBe("28000+1");
    expect(press("28000+", "backspace")).toBe("28000");
    expect(press("5", "backspace")).toBe("0");
    expect(press("0", "backspace")).toBe("0");
  });
});

describe("evaluateExpression", () => {
  it("cộng trừ từ trái sang phải", () => {
    expect(value("28000+15000")).toBe(43000);
    expect(value("100-30+5")).toBe(75);
  });
  it("× ÷ tính trước + −", () => {
    expect(value("2+3*4")).toBe(14);
    expect(value("20-12/4")).toBe(17);
    expect(value("2*3+4*5")).toBe(26);
  });
  it("chia làm tròn về số nguyên từng bước", () => {
    expect(value("10/3")).toBe(3);
    expect(value("11/3")).toBe(4);
    expect(value("1/2")).toBe(1);
    expect(value("10/4*3")).toBe(9); // round(2.5)=3, rồi 3*3
  });
  it("chia cho 0", () => {
    expect(value("5/0")).toBe("divide-by-zero");
    expect(value("5+3/0")).toBe("divide-by-zero");
  });
  it("kết quả âm", () => {
    expect(value("5-10")).toBe("negative");
    expect(value("5-10+20")).toBe(15); // trung gian âm vẫn được
  });
  it("tràn số nguyên an toàn", () => {
    expect(value("999999999999*999999999999")).toBe("overflow");
    expect(value("999999999999*9999")).toBe("overflow");
    expect(value("999999999999*9000")).toBe(8999999999991000);
  });
  it("bỏ qua phép tính thừa ở cuối", () => {
    expect(value("28000+")).toBe(28000);
    expect(value("28000*")).toBe(28000);
  });
  it("số đơn và 0", () => {
    expect(value("0")).toBe(0);
    expect(value("")).toBe(0);
    expect(value("123")).toBe(123);
  });
});

describe("formatExpression / tiện ích", () => {
  it("hiện biểu thức có phân cách nghìn và ký hiệu đẹp", () => {
    expect(formatExpression("28000+15000")).toBe("28.000 + 15.000");
    expect(formatExpression("1000*2/4-5")).toBe("1.000 × 2 ÷ 4 − 5");
    expect(formatExpression("28000+")).toBe("28.000 + ");
  });
  it("không có phép tính → rỗng", () => {
    expect(formatExpression("28000")).toBe("");
    expect(hasOperator("28000")).toBe(false);
    expect(hasOperator("1+2")).toBe(true);
  });
  it("tokenize / sanitize", () => {
    expect(tokenize("12+3")).toEqual(["12", "+", "3"]);
    expect(tokenize("")).toEqual(["0"]);
    expect(sanitizeExpression("1.234")).toBe("1234");
    expect(sanitizeExpression("007+1a")).toBe("7+1");
    expect(sanitizeExpression("")).toBe("0");
  });
  it("phím vật lý", () => {
    expect(calcKeyFromKeyboard("7")).toBe("7");
    expect(calcKeyFromKeyboard("x")).toBe("*");
    expect(calcKeyFromKeyboard("*")).toBe("*");
    expect(calcKeyFromKeyboard("/")).toBe("/");
    expect(calcKeyFromKeyboard("-")).toBe("-");
    expect(calcKeyFromKeyboard("Backspace")).toBe("backspace");
    expect(calcKeyFromKeyboard("a")).toBeNull();
    expect(calcKeyFromKeyboard("Enter")).toBeNull();
  });
});
