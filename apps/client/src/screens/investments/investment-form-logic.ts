import {
  computePosition,
  firstNegativeHolding,
  formatQtyMilli,
  formatVnd,
  type InvestmentAsset,
  type InvestmentEntry,
  type InvestmentProduct,
  type JarView,
  MILLI_PER_CHI,
  mulDivRound,
  priceUnitMilli,
  valueAtPrice,
} from "@jars/core";
import {
  formatSilverPieceOrLuong,
  isSilverProduct,
} from "./investment-silver-logic";

export const SHORT_PRODUCT_LABEL: Record<InvestmentProduct, string> = {
  ring: "Nhẫn tròn",
  sjc: "SJC miếng",
  silver_1l: "Bạc 1 lượng",
  silver_5l: "Bạc 5 lượng",
  silver_10l: "Bạc 10 lượng",
  silver_500g: "Bạc 0,5 kg",
  silver_1kg: "Bạc 1 kg",
};

/**
 * Parse chuỗi số chỉ người dùng gõ (`"2"`, `"1,5"`, `"1.5"`, `"0,25"`) → `qtyMilli` (số nguyên > 0).
 * Trả về `null` nếu rỗng, <= 0, quá 3 chữ số thập phân hoặc sai định dạng. Không dùng float.
 */
export function parseQtyChiInput(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  const normalized = trimmed.startsWith(".") ? `0${trimmed}` : trimmed;
  if (!/^\d+(?:\.\d{1,3})?$/.test(normalized)) return null;
  const [wholeStr = "0", fracStr = ""] = normalized.split(".");
  const whole = Number(wholeStr);
  const frac = Number(fracStr.padEnd(3, "0"));
  const milli = whole * MILLI_PER_CHI + frac;
  if (!Number.isSafeInteger(milli) || milli <= 0) return null;
  return milli;
}

/** `qtyMilli` → chuỗi số chỉ để điền ô nhập (`2000` → `"2"`, `1100` → `"1,1"`, `0` → `""`). */
export function formatQtyChiInput(qtyMilli: number): string {
  if (!Number.isSafeInteger(qtyMilli) || qtyMilli <= 0) return "";
  const whole = Math.floor(qtyMilli / MILLI_PER_CHI);
  const frac = qtyMilli % MILLI_PER_CHI;
  if (frac === 0) return String(whole);
  const digits = String(frac).padStart(3, "0").replace(/0+$/, "");
  return `${whole},${digits}`;
}

/** `qtyMilli` → chuỗi số chỉ hiển thị (luôn theo đơn vị chỉ với dấu phẩy, `0` → `"0"`). */
export function formatChiQty(qtyMilli: number): string {
  if (!Number.isSafeInteger(qtyMilli) || qtyMilli <= 0) return "0";
  return formatQtyChiInput(qtyMilli);
}

/** Chuẩn hoá chuỗi người dùng gõ trên ô số chỉ: đổi `.` → `,`, bỏ số `0` thừa ở đầu. */
export function normalizeQtyChiInput(raw: string): string {
  const withComma = raw.replace(/\./g, ",");
  return withComma.replace(/^0+(?=\d)/, "");
}

/**
 * Cộng/trừ 1 CHỈ (`1000` milli) và GIỮ phần lẻ:
 * - `2,3` + 1 → `3,3`; `1,7` − 1 → `0,7`; `1,0` − 1 → `0`; `0,4` − 1 → giữ `0,4`.
 * - Nếu có `maxMilli` (chế độ bán): `+` kẹp về đúng `maxMilli`.
 */
export function stepWholeChi(
  qtyMilli: number,
  dir: 1 | -1,
  maxMilli?: number,
): number {
  const cur = Number.isSafeInteger(qtyMilli) && qtyMilli > 0 ? qtyMilli : 0;
  const next =
    dir === -1
      ? cur >= MILLI_PER_CHI
        ? cur - MILLI_PER_CHI
        : cur
      : cur + MILLI_PER_CHI;
  if (maxMilli === undefined) return next;
  const cap = Math.max(0, maxMilli);
  return Math.min(cap, next);
}

/**
 * Giữ phần nguyên, đặt phần mười (`tenth` từ `0..9`):
 * `2,7` + bấm `0,1` → `2,1`; bấm `Chẵn` (`0`) → `2,0`.
 * Nếu kết quả `<= 0` hoặc vượt `maxMilli` thì giữ nguyên `qtyMilli`.
 */
export function setTenth(
  qtyMilli: number,
  tenth: number,
  maxMilli?: number,
): number {
  const cur = Number.isSafeInteger(qtyMilli) && qtyMilli > 0 ? qtyMilli : 0;
  if (!Number.isInteger(tenth) || tenth < 0 || tenth > 9) return cur;
  const whole = Math.floor(cur / MILLI_PER_CHI);
  const target = whole * MILLI_PER_CHI + tenth * 100;
  if (target <= 0) return cur;
  if (maxMilli !== undefined && target > Math.max(0, maxMilli)) return cur;
  return target;
}

export interface QtyChipModel {
  key: string;
  label: string;
  qtyMilli: number;
  selected: boolean;
  disabled: boolean;
}

/**
 * Hàng chip số chẵn:
 * - Mua: `1 · 2 · 5 · 10`.
 * - Bán: `1 · 2 · "Tất cả <số đang giữ>"` (tắt chip vượt số đang giữ).
 */
export function wholeChips(
  mode: "mua" | "ban",
  qtyMilli: number | null,
  heldMilli: number,
): QtyChipModel[] {
  if (mode === "mua") {
    const presets: readonly [string, number][] = [
      ["1", 1000],
      ["2", 2000],
      ["5", 5000],
      ["10", 10000],
    ];
    return presets.map(([label, preset]) => ({
      key: label,
      label,
      qtyMilli: preset,
      selected: qtyMilli === preset,
      disabled: false,
    }));
  }
  const safeHeld = Math.max(0, heldMilli);
  const presets: readonly [string, number][] = [
    ["1", 1000],
    ["2", 2000],
  ];
  const out: QtyChipModel[] = presets.map(([label, preset]) => {
    const disabled = safeHeld <= 0 || preset > safeHeld;
    return {
      key: label,
      label,
      qtyMilli: preset,
      selected: !disabled && qtyMilli === preset,
      disabled,
    };
  });
  out.push({
    key: "all",
    label: safeHeld > 0 ? `Tất cả ${formatChiQty(safeHeld)}` : "Tất cả",
    qtyMilli: safeHeld,
    selected: safeHeld > 0 && qtyMilli === safeHeld,
    disabled: safeHeld <= 0,
  });
  return out;
}

export interface TenthChipModel {
  tenth: number;
  label: string;
  targetMilli: number;
  selected: boolean;
  disabled: boolean;
}

/**
 * Lưới chip phần lẻ (`Chẵn`, `0,1` … `0,9`):
 * - Tắt nếu kết quả `= 0` hoặc vượt `maxMilli`.
 * - Nếu giá trị hiện tại có phần lẻ không tròn `0,1` (vd `0,25`) thì không chip nào được chọn.
 */
export function tenthChips(
  qtyMilli: number | null,
  maxMilli?: number,
): TenthChipModel[] {
  const cur = qtyMilli !== null && qtyMilli > 0 ? qtyMilli : 0;
  const whole = Math.floor(cur / MILLI_PER_CHI);
  const frac = cur % MILLI_PER_CHI;
  const isRoundTenth = cur > 0 && frac % 100 === 0;
  const activeTenth = isRoundTenth ? frac / 100 : -1;
  const cap = maxMilli !== undefined ? Math.max(0, maxMilli) : undefined;

  return Array.from({ length: 10 }, (_, tenth) => {
    const targetMilli = whole * MILLI_PER_CHI + tenth * 100;
    const disabled =
      targetMilli === 0 || (cap !== undefined && targetMilli > cap);
    return {
      tenth,
      label: tenth === 0 ? "Chẵn" : `0,${tenth}`,
      targetMilli,
      selected: !disabled && activeTenth === tenth,
      disabled,
    };
  });
}

/** Chuẩn hoá chuỗi tiền nhập tay (gõ số hoặc có dấu chấm) → chuỗi nhóm 3 chữ số (`"14.050.000"`). */
export function formatVndDigitsInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits === "") return "";
  const trimmed = digits.replace(/^0+(?=\d)/, "");
  return trimmed.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Parse chuỗi tiền dương (`> 0`) thành số nguyên VND. */
export function parsePositiveVndInput(raw: string): number | null {
  const digits = raw.replace(/\./g, "").trim();
  if (!/^\d+$/.test(digits)) return null;
  const val = Number(digits);
  if (!Number.isSafeInteger(val) || val <= 0) return null;
  return val;
}

/**
 * Tính tổng tiền = `round(qtyMilli × giá / priceUnitMilli(asset))` khi cả hai hợp lệ
 * (vàng: giá/chỉ chia 1.000; bạc: giá/lượng chia 10.000).
 */
export function computeEntryTotal(
  qtyMilli: number | null,
  pricePerChi: number | null,
  asset: InvestmentAsset = "gold",
): number | null {
  if (
    qtyMilli === null ||
    pricePerChi === null ||
    qtyMilli <= 0 ||
    pricePerChi <= 0
  ) {
    return null;
  }
  return valueAtPrice(qtyMilli, pricePerChi, asset);
}

/**
 * Sau khi seed một giao dịch đang sửa, dữ liệu của render trước vẫn chưa có
 * số chỉ/giá. Không tự tính ở lượt effect đó để tránh xoá tổng tiền vừa seed.
 */
export function shouldAutoComputeEntryTotal(input: {
  totalEdited: boolean;
  justSeededEdit: boolean;
}): boolean {
  return !input.totalEdited && !input.justSeededEdit;
}

/** Quyết định autofocus ô số lượng desktop, không làm vàng focus lại khi đổi sản phẩm. */
export function shouldAutofocusDesktopQty(input: {
  asset: InvestmentAsset;
  product: InvestmentProduct;
  goldAlreadyFocused: boolean;
}): boolean {
  if (input.asset === "gold") return !input.goldAlreadyFocused;
  return input.product === "silver_1l";
}

export function buildFormCta(opts: {
  isEdit: boolean;
  mode: "mua" | "ban";
  qtyMilli: number | null;
  availableHeldMilli: number;
}): { label: string; qtyValid: boolean } {
  const qtyValid =
    opts.qtyMilli !== null &&
    opts.qtyMilli > 0 &&
    (opts.mode !== "ban" ||
      (opts.availableHeldMilli > 0 &&
        opts.qtyMilli <= opts.availableHeldMilli));
  if (!qtyValid || opts.qtyMilli === null) {
    return { label: "Chọn số chỉ", qtyValid: false };
  }
  if (opts.isEdit) {
    return { label: "Lưu thay đổi", qtyValid: true };
  }
  const qtyLabel = `${formatChiQty(opts.qtyMilli)} chỉ`;
  return {
    label: opts.mode === "ban" ? `Lưu bán ${qtyLabel}` : `Lưu mua ${qtyLabel}`,
    qtyValid: true,
  };
}

export {
  type FormTargetSelection,
  type ResolveFormSeedInput,
  type ResolveFormSeedResult,
  resolveFormTargetSeed,
} from "./investment-form-seed";

export interface RealizedPnlPreview {
  avgCostPerChi: number;
  costShare: number;
  realizedPnl: number;
}

/** Xem trước lãi/lỗ đã chốt theo vốn bình quân gia quyền khi bán. */
export function previewRealizedPnl(
  base: { heldMilli: number; cost: number },
  qtyMilli: number,
  sellAmount: number,
  asset: InvestmentAsset = "gold",
): RealizedPnlPreview | null {
  if (
    base.heldMilli <= 0 ||
    qtyMilli <= 0 ||
    qtyMilli > base.heldMilli ||
    sellAmount <= 0
  ) {
    return null;
  }
  // `avgCostPerChi` = vốn TB trên một đơn vị báo giá (vàng: chỉ, bạc: lượng).
  const avg = mulDivRound(base.cost, priceUnitMilli(asset), base.heldMilli);
  const costShare =
    qtyMilli >= base.heldMilli
      ? base.cost
      : mulDivRound(base.cost, qtyMilli, base.heldMilli);
  return {
    avgCostPerChi: avg,
    costShare,
    realizedPnl: sellAmount - costShare,
  };
}

/** Trạng thái vị thế nền khi bỏ qua `excludeEntryId` (dùng khi sửa một lần ghi). */
export function basePositionForForm(
  entries: readonly InvestmentEntry[],
  excludeEntryId?: string,
) {
  const filtered = excludeEntryId
    ? entries.filter((e) => e.id !== excludeEntryId)
    : entries;
  return computePosition(filtered);
}

export interface EditComparisonModel {
  oldText: string;
  newText: string;
}

export interface GrowthImpactModel {
  jarName: string;
  label: string;
  fromBalance: number | null;
  toBalance: number | null;
  cashFootNote: string;
  editComparison: EditComparisonModel | null;
}

/** Tính ảnh hưởng lên hũ Tăng trưởng (trước → sau), khối Bản cũ/Bản mới (khi sửa) và ghi chú. */
export function computeGrowthImpact(opts: {
  savingJar: Pick<JarView, "name" | "balance"> | null;
  mode: "mua" | "ban";
  amount: number;
  qtyMilli?: number | null;
  originalEntry?: Pick<InvestmentEntry, "kind" | "qtyMilli" | "amount"> | null;
  product?: InvestmentProduct;
}): GrowthImpactModel {
  const jarName = opts.savingJar?.name ?? "Tăng trưởng";
  const safeAmount =
    Number.isSafeInteger(opts.amount) && opts.amount > 0 ? opts.amount : 0;
  const newDelta = opts.mode === "mua" ? -safeAmount : safeAmount;
  const origDelta = opts.originalEntry
    ? opts.originalEntry.kind === "buy"
      ? -opts.originalEntry.amount
      : opts.originalEntry.amount
    : 0;
  const fromBalance = opts.savingJar ? opts.savingJar.balance : null;
  const toBalance =
    fromBalance !== null ? fromBalance - origDelta + newDelta : null;
  const label =
    opts.mode === "ban" ? `Tiền về ${jarName}` : `Lấy từ ${jarName}`;
  const amtText = formatVnd(safeAmount, { symbol: false });
  const silver = opts.product !== undefined && isSilverProduct(opts.product);
  const cashFootNote = opts.originalEntry
    ? silver
      ? "Sửa số lượng thì vốn TB và lãi/lỗ của các lần bán sau được tính lại. Không đổi được quy cách/hãng — xoá rồi ghi lại."
      : "Sửa số chỉ thì giá vốn trung bình và lãi/lỗ của các lần bán sau được tính lại."
    : opts.mode === "ban"
      ? `Số dư tiền mặt +${amtText}. Không tính là khoản thu, không vào công thức chia.`
      : `Số dư tiền mặt −${amtText}. Không tính là chi tiêu, không vào Thống kê.`;

  const qtyText = (qty: number): string =>
    opts.product !== undefined && isSilverProduct(opts.product)
      ? formatSilverPieceOrLuong(opts.product, qty)
      : `${formatChiQty(qty)} chỉ`;
  const editComparison: EditComparisonModel | null = opts.originalEntry
    ? {
        oldText: `${qtyText(opts.originalEntry.qtyMilli)} · ${formatVnd(opts.originalEntry.amount, { symbol: false })}`,
        newText: `${qtyText(opts.qtyMilli && opts.qtyMilli > 0 ? opts.qtyMilli : 0)} · ${amtText}`,
      }
    : null;

  return {
    jarName,
    label,
    fromBalance,
    toBalance,
    cashFootNote,
    editComparison,
  };
}

export type { DesktopFormKeyAction } from "./investment-form-keys";
export {
  formatInvestmentActionError,
  resolveDesktopFormKeyAction,
} from "./investment-form-keys";

export interface ValidateInvestmentFormInput {
  mode: "mua" | "ban";
  qtyMilli: number | null;
  amount: number | null;
  occurredAt: string;
  availableHeldMilli: number;
  editingEntryId?: string;
  existingEntries?: readonly InvestmentEntry[];
  asset?: InvestmentAsset;
}

export interface InvestmentFormIssues {
  qty?: string;
  amount?: string;
  oversell?: string;
}

export function validateInvestmentForm(
  input: ValidateInvestmentFormInput,
): InvestmentFormIssues {
  const issues: InvestmentFormIssues = {};
  const asset = input.asset ?? "gold";
  if (input.qtyMilli === null || input.qtyMilli <= 0) {
    issues.qty =
      asset === "silver"
        ? "Nhập số lượng lớn hơn 0."
        : "Nhập số chỉ lớn hơn 0.";
  }
  if (input.amount === null || input.amount <= 0) {
    issues.amount = "Nhập tổng tiền lớn hơn 0.";
  }
  if (input.mode === "ban") {
    if (input.availableHeldMilli <= 0) {
      issues.oversell =
        asset === "silver"
          ? "Chưa giữ bạc để bán ở quy cách và hãng này."
          : "Chưa có vàng để bán ở sản phẩm và tiệm này.";
    } else if (
      input.qtyMilli !== null &&
      input.qtyMilli > input.availableHeldMilli
    ) {
      issues.oversell = `Bán quá số đang giữ (đang có ${formatQtyMilli(input.availableHeldMilli, asset)}).`;
    }
  }
  if (
    !issues.oversell &&
    input.editingEntryId &&
    input.existingEntries &&
    input.qtyMilli !== null &&
    input.qtyMilli > 0 &&
    input.amount !== null &&
    input.amount > 0
  ) {
    const simulated = input.existingEntries.map((e) =>
      e.id === input.editingEntryId
        ? {
            ...e,
            qtyMilli: input.qtyMilli as number,
            amount: input.amount as number,
            occurredAt: input.occurredAt,
          }
        : e,
    );
    const bad = firstNegativeHolding(simulated);
    if (bad !== null) {
      const before = Math.max(0, bad.heldMilli + bad.entry.qtyMilli);
      issues.oversell = `Thay đổi này làm số đang giữ bị âm ở lần bán sau (lúc đó chỉ còn ${formatQtyMilli(before, asset)}).`;
    }
  }
  return issues;
}
