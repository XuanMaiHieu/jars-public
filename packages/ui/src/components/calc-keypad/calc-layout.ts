import { dim } from "../shared/metrics";
import type { CalcDigitKey, CalcOp } from "./calc-logic";

export type CalcKeyDef =
  | { kind: "digit"; key: CalcDigitKey }
  | { kind: "op"; key: CalcOp; label: string }
  | { kind: "equals"; key: "=" };

/** Lưới 4 cột: 7 8 9 ÷ / 4 5 6 × / 1 2 3 − / 000 0 = +; hàng cuối là [Lưu (3 cột)] [⌫]. */
export const CALC_KEY_LAYOUT: readonly CalcKeyDef[] = [
  { kind: "digit", key: "7" },
  { kind: "digit", key: "8" },
  { kind: "digit", key: "9" },
  { kind: "op", key: "/", label: "Chia" },
  { kind: "digit", key: "4" },
  { kind: "digit", key: "5" },
  { kind: "digit", key: "6" },
  { kind: "op", key: "*", label: "Nhân" },
  { kind: "digit", key: "1" },
  { kind: "digit", key: "2" },
  { kind: "digit", key: "3" },
  { kind: "op", key: "-", label: "Trừ" },
  { kind: "digit", key: "000" },
  { kind: "digit", key: "0" },
  { kind: "equals", key: "=" },
  { kind: "op", key: "+", label: "Cộng" },
];

/** Chiều cao phím theo chiều cao màn: màn thấp thì phím thấp để Lưu luôn thấy được. */
export function calcKeyHeight(screenHeight: number): number {
  if (screenHeight < 700) return 42;
  if (screenHeight < 800) return 46;
  return dim.keypadKey;
}
