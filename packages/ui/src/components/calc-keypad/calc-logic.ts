/**
 * Logic thuần của bàn phím tính (W-01): biểu thức dạng chuỗi như "28000+15000*2".
 * Toán tử lưu bằng ký tự ASCII (`+ - * /`), hiển thị bằng `formatExpression`.
 */

export type CalcOp = "+" | "-" | "*" | "/";
export type CalcDigitKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "000";
export type CalcKey = CalcDigitKey | CalcOp | "backspace";

/** Mỗi số trong biểu thức tối đa 12 chữ số (như bàn phím số cũ). */
export const CALC_MAX_DIGITS = 12;

export const CALC_OPS: readonly CalcOp[] = ["+", "-", "*", "/"];

/** Ký tự hiển thị cho từng phép tính. */
export const CALC_OP_SYMBOL: Record<CalcOp, string> = {
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
};

export type CalcFailure = "negative" | "divide-by-zero" | "overflow";

export type CalcResult =
  | { ok: true; value: number }
  | { ok: false; reason: CalcFailure };

/** Câu báo lỗi cho người dùng, theo nguyên nhân. */
export const CALC_FAILURE_MESSAGE: Record<CalcFailure, string> = {
  negative: "Kết quả phép tính bị âm.",
  "divide-by-zero": "Không thể chia cho 0.",
  overflow: "Số tiền vượt giới hạn cho phép.",
};

export function isCalcOp(ch: string): ch is CalcOp {
  return ch === "+" || ch === "-" || ch === "*" || ch === "/";
}

/** Tách thành số và phép tính; chuỗi rỗng → ["0"]. */
export function tokenize(expr: string): string[] {
  return expr.match(/\d+|[+\-*/]/g) ?? ["0"];
}

export function hasOperator(expr: string): boolean {
  return /[+\-*/]/.test(expr);
}

function stripLeadingZeros(expr: string): string {
  // Bỏ số 0 đứng đầu của từng số, vd "5+007" → "5+7"; "000" → "0".
  return expr.replace(/(^|[+\-*/])0+(?=\d)/g, "$1");
}

/** Chuẩn hoá chuỗi thô (vd "1.234", "007") về biểu thức hợp lệ. */
export function sanitizeExpression(raw: string): string {
  const cleaned = raw.replace(/[^\d+\-*/]/g, "");
  return stripLeadingZeros(cleaned === "" ? "0" : cleaned);
}

/**
 * Áp một phím vào biểu thức.
 * - Phép tính đầu biểu thức (khi còn "0") bị bỏ qua; hai phép liền nhau: phép sau thay phép trước.
 * - Số quá `CALC_MAX_DIGITS` chữ số: bỏ qua cả lần bấm (giữ nguyên).
 * - `backspace` xoá một ký tự; hết thì về "0".
 */
export function applyCalcKey(expr: string, key: CalcKey): string {
  const e = expr === "" ? "0" : expr;
  const last = e.slice(-1);
  if (key === "backspace") return e.slice(0, -1) || "0";
  if (isCalcOp(key)) {
    if (e === "0") return e;
    return isCalcOp(last) ? e.slice(0, -1) + key : e + key;
  }
  const cur = /\d+$/.exec(e)?.[0] ?? "";
  const merged = cur + key;
  if (merged.replace(/^0+/, "").length > CALC_MAX_DIGITS) return e;
  const base = cur === "0" ? e.slice(0, -1) : e;
  return stripLeadingZeros(base + key);
}

/**
 * Tính biểu thức: × ÷ trước, + − sau, từ trái sang phải. Chia làm tròn về số nguyên
 * (VND) ở từng bước chia. Phép tính thừa ở cuối ("28000+") bị bỏ qua.
 * Lỗi: chia 0, kết quả âm, hoặc số vượt số nguyên an toàn (giới hạn số tiền của @jars/core).
 */
export function evaluateExpression(expr: string): CalcResult {
  const tokens = tokenize(expr);
  const nums: number[] = [];
  const ops: CalcOp[] = [];
  for (const t of tokens) {
    if (isCalcOp(t)) ops.push(t);
    else nums.push(Number(t));
  }
  if (ops.length >= nums.length) ops.pop();

  const terms: number[] = [nums[0] ?? 0];
  const addOps: ("+" | "-")[] = [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    const n = nums[i + 1] ?? 0;
    const prev = terms[terms.length - 1] ?? 0;
    if (op === "*") {
      const v = prev * n;
      if (!Number.isSafeInteger(v)) return { ok: false, reason: "overflow" };
      terms[terms.length - 1] = v;
    } else if (op === "/") {
      if (n === 0) return { ok: false, reason: "divide-by-zero" };
      terms[terms.length - 1] = Math.round(prev / n);
    } else if (op === "+" || op === "-") {
      addOps.push(op);
      terms.push(n);
    }
  }
  let result = terms[0] ?? 0;
  for (let i = 0; i < addOps.length; i++) {
    const t = terms[i + 1] ?? 0;
    result = addOps[i] === "+" ? result + t : result - t;
    if (!Number.isSafeInteger(result)) return { ok: false, reason: "overflow" };
  }
  if (result < 0) return { ok: false, reason: "negative" };
  return { ok: true, value: result };
}

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "28000+15000" → "28.000 + 15.000" (dấu phép tính dạng hiển thị). Không có phép tính → "". */
export function formatExpression(expr: string): string {
  if (!hasOperator(expr)) return "";
  return tokenize(expr)
    .map((t) => (isCalcOp(t) ? ` ${CALC_OP_SYMBOL[t]} ` : group(t)))
    .join("");
}

/**
 * Phím vật lý (web) → phím tính. Hỗ trợ chữ số, `+ - * /`, `x`/`X` (nhân), Backspace.
 * Trả null cho phím không liên quan (`=` và Enter do người gọi xử lý).
 */
export function calcKeyFromKeyboard(key: string): CalcKey | null {
  if (/^[0-9]$/.test(key)) return key as CalcDigitKey;
  if (key === "x" || key === "X") return "*";
  if (isCalcOp(key)) return key;
  if (key === "Backspace") return "backspace";
  return null;
}
