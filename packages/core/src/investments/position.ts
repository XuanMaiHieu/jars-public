/**
 * Pure investment rules (PRD-06 §3, ADR 21). No DB, no clock.
 *
 * Quantities are integer thousandths of a "chỉ" (`qtyMilli`), money is
 * integer VND. Every division is done on BigInt and rounded HALF UP (all
 * operands are ≥ 0), so results are exact integers on every device:
 *
 * - weighted-average cost (bình quân gia quyền), entries in time order:
 *     buy  : held += qty; cost += amount
 *     sell : share = held === qty ? cost              (selling everything
 *                                                      takes the whole cost)
 *                                 : round(cost × qty / held)
 *            held −= qty; cost −= share; realized += amount − share
 *   So cost never drifts below 0 and a full liquidation always leaves 0.
 * - value = round(heldMilli × pricePerChi / 1000).
 *
 * Order: `occurredAt` as an instant, then buys before sells at the same
 * instant (a buy and a sell typed with the same minute never fail the
 * "held ≥ 0" check), then id — the same on every device.
 */
import type { InvestmentAsset, InvestmentEntryKind } from "@jars/db";
import { compareInstants } from "../sync/instant";

export const MILLI_PER_CHI = 1000;
export const MILLI_PER_LUONG = 10_000;

/** Quantity stays in thousandths of a chỉ; prices use this divisor. */
export function priceUnitMilli(asset: InvestmentAsset): number {
  return asset === "silver" ? MILLI_PER_LUONG : MILLI_PER_CHI;
}

export interface PositionEntry {
  id: string;
  kind: InvestmentEntryKind;
  qtyMilli: number;
  amount: number;
  occurredAt: string;
}

/** `round(a × b / c)` half up, for a, b ≥ 0 and c > 0 (exact via BigInt). */
export function mulDivRound(a: number, b: number, c: number): number {
  if (c <= 0) throw new Error("mulDivRound: divisor must be > 0");
  const num = BigInt(a) * BigInt(b);
  const den = BigInt(c);
  return Number((num * 2n + den) / (den * 2n));
}

function compareEntries(a: PositionEntry, b: PositionEntry): number {
  const t = compareInstants(a.occurredAt, b.occurredAt);
  if (t !== 0) return t;
  if (a.kind !== b.kind) return a.kind === "buy" ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Time order used by every computation here. Does not mutate the input. */
export function sortPositionEntries<T extends PositionEntry>(
  entries: readonly T[],
): T[] {
  return [...entries].sort(compareEntries);
}

export interface PositionState {
  /** Σ buy − Σ sell quantities so far (may be < 0 only for bad synced data). */
  heldMilli: number;
  /** Weighted-average cost of what is held. */
  cost: number;
  realizedPnl: number;
  totalBought: number;
  totalSold: number;
  boughtMilli: number;
  soldMilli: number;
}

export const EMPTY_POSITION: PositionState = {
  heldMilli: 0,
  cost: 0,
  realizedPnl: 0,
  totalBought: 0,
  totalSold: 0,
  boughtMilli: 0,
  soldMilli: 0,
};

/**
 * One step of the weighted-average walk. A sell from an empty or negative
 * holding (only possible with conflicting synced rows) takes no cost:
 * the whole amount is realized.
 */
export function applyEntry(
  s: PositionState,
  e: Pick<PositionEntry, "kind" | "qtyMilli" | "amount">,
): PositionState {
  if (e.kind === "buy") {
    return {
      ...s,
      heldMilli: s.heldMilli + e.qtyMilli,
      cost: s.cost + e.amount,
      totalBought: s.totalBought + e.amount,
      boughtMilli: s.boughtMilli + e.qtyMilli,
    };
  }
  let share = 0;
  if (s.heldMilli > 0) {
    share =
      e.qtyMilli >= s.heldMilli
        ? s.cost
        : mulDivRound(s.cost, e.qtyMilli, s.heldMilli);
  }
  return {
    ...s,
    heldMilli: s.heldMilli - e.qtyMilli,
    cost: s.cost - share,
    realizedPnl: s.realizedPnl + e.amount - share,
    totalSold: s.totalSold + e.amount,
    soldMilli: s.soldMilli + e.qtyMilli,
  };
}

/** Position after every entry (any order in, sorted here). */
export function computePosition(
  entries: readonly PositionEntry[],
): PositionState {
  let s = EMPTY_POSITION;
  for (const e of sortPositionEntries(entries)) s = applyEntry(s, e);
  return s;
}

/**
 * First entry (in time order) after which the held quantity is negative,
 * or null when it never is (PRD-06 §8 #1, #2).
 */
export function firstNegativeHolding<T extends PositionEntry>(
  entries: readonly T[],
): { entry: T; heldMilli: number } | null {
  let held = 0;
  for (const e of sortPositionEntries(entries)) {
    held += e.kind === "buy" ? e.qtyMilli : -e.qtyMilli;
    if (held < 0) return { entry: e, heldMilli: held };
  }
  return null;
}

/** Cost per chỉ of what is held; null when nothing is held. */
export function averageCostPerChi(s: PositionState): number | null {
  if (s.heldMilli <= 0) return null;
  return mulDivRound(s.cost, MILLI_PER_CHI, s.heldMilli);
}

/** Cost per price unit: chỉ for gold, lượng for silver. */
export function averageCostPerUnit(
  s: PositionState,
  asset: InvestmentAsset,
): number | null {
  if (s.heldMilli <= 0) return null;
  return mulDivRound(s.cost, priceUnitMilli(asset), s.heldMilli);
}

/** `heldMilli × pricePerChi / 1000`, rounded half up; 0 when nothing is held. */
export function valueAtPrice(
  heldMilli: number,
  price: number,
  asset: InvestmentAsset = "gold",
): number {
  if (heldMilli <= 0) return 0;
  return mulDivRound(heldMilli, price, priceUnitMilli(asset));
}

/** Cash effect of one entry: − paid for a buy, + received for a sell. */
export function investmentEntryEffect(
  kind: InvestmentEntryKind,
  amount: number,
): number {
  return kind === "buy" ? -amount : amount;
}

function formatChi(milli: number): string {
  const whole = Math.floor(milli / MILLI_PER_CHI);
  const frac = milli % MILLI_PER_CHI;
  if (frac === 0) return String(whole);
  const digits = String(frac).padStart(3, "0").replace(/0+$/, "");
  return `${whole},${digits}`;
}

/**
 * Vietnamese quantity label (PRD-06 §3): 2000 → "2 chỉ", 500 → "0,5 chỉ",
 * 12000 → "1 lượng 2 chỉ", 10000 → "1 lượng". Negative → "−…".
 */
export function formatQtyMilli(
  qtyMilli: number,
  asset: InvestmentAsset = "gold",
): string {
  if (!Number.isSafeInteger(qtyMilli)) {
    throw new Error(`formatQtyMilli: not an integer ${String(qtyMilli)}`);
  }
  if (qtyMilli < 0) return `−${formatQtyMilli(-qtyMilli, asset)}`;
  if (asset === "silver") {
    const whole = Math.floor(qtyMilli / MILLI_PER_LUONG);
    // qtyMilli is thousandths of a chỉ: one lượng has four decimal places.
    const frac = qtyMilli % MILLI_PER_LUONG;
    if (frac === 0) return `${whole} lượng`;
    const digits = String(frac).padStart(4, "0").replace(/0+$/, "");
    return `${whole},${digits} lượng`;
  }
  const luong = Math.floor(qtyMilli / MILLI_PER_LUONG);
  const rest = qtyMilli % MILLI_PER_LUONG;
  if (luong === 0) return `${formatChi(rest)} chỉ`;
  if (rest === 0) return `${luong} lượng`;
  return `${luong} lượng ${formatChi(rest)} chỉ`;
}
