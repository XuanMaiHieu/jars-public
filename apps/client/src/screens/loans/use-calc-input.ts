import {
  applyCalcKey,
  type CalcFailure,
  type CalcKey,
  calcKeyFromKeyboard,
  evaluateExpression,
  hasOperator,
} from "@jars/ui/components";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

export interface CalcInput {
  expr: string;
  setExpr: (e: string) => void;
  /** Số tiền đã tính; 0 khi biểu thức lỗi. */
  amount: number;
  failure: CalcFailure | null;
  hasOp: boolean;
  pressKey: (key: CalcKey) => void;
  equals: () => void;
}

/**
 * Trạng thái bàn phím tính dùng chung cho sheet ghi nhận trả và form thêm khoản
 * (cùng `applyCalcKey` / `evaluateExpression` với form giao dịch). Web: bàn phím thật
 * gõ biểu thức, Enter gọi `onEnter`, trừ khi đang gõ trong ô nhập hoặc `active` = false.
 */
export function useCalcInput(
  initial: string,
  opts: { active: boolean; onEnter: () => void },
): CalcInput {
  const [expr, setExpr] = useState(initial);
  const calc = evaluateExpression(expr);
  const hasOp = hasOperator(expr);
  const pressKey = (key: CalcKey) => setExpr((e) => applyCalcKey(e, key));
  const equals = () => {
    if (hasOp && calc.ok) setExpr(String(calc.value));
  };

  const latest = useRef({ pressKey, equals, opts });
  latest.current = { pressKey, equals, opts };
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      const { pressKey: press, equals: eq, opts: o } = latest.current;
      if (!o.active) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || el?.isContentEditable) {
        return;
      }
      if (e.key === "Enter") {
        if (e.repeat) return;
        e.preventDefault();
        o.onEnter();
      } else if (e.key === "=") {
        e.preventDefault();
        eq();
      } else {
        const key = calcKeyFromKeyboard(e.key);
        if (key) {
          e.preventDefault();
          press(key);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return {
    expr,
    setExpr,
    amount: calc.ok ? calc.value : 0,
    failure: calc.ok ? null : calc.reason,
    hasOp,
    pressKey,
    equals,
  };
}
