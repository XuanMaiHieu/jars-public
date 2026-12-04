/**
 * Codecs + content equality of the three investment tabs (ADR 21, PRD-06
 * §7): `investments`, `investment_entries`, `asset_prices`. Plain LWW
 * tables (`lww-tables.ts` holds the shared description).
 *
 * A row = 3 display columns on the left (A–C: names, labels; written, never
 * read) + the machine columns in `*_SYNC_COLUMNS` order. Any machine cell
 * that does not decode (bad enum, non-integer quantity / amount / price,
 * buy price above sell price, an `asset_prices` id that is not
 * `assetPriceId(provider, product, date)`) → `malformed` (reported as
 * `MALFORMED_REMOTE_ROW`, never blocks the cycle). The id check keeps "one
 * row per shop + product + day": two devices always share the id, LWW keeps
 * one, a price is never counted twice.
 */
import {
  ASSET_PRICE_SYNC_COLUMNS,
  type AssetPriceSyncColumn,
  INVESTMENT_ASSETS,
  INVESTMENT_ENTRY_KINDS,
  INVESTMENT_ENTRY_SYNC_COLUMNS,
  INVESTMENT_PRODUCTS,
  INVESTMENT_PROVIDERS,
  INVESTMENT_SYNC_COLUMNS,
  type InvestmentEntrySyncColumn,
  type InvestmentSyncColumn,
} from "@jars/db";
import { assetPriceId } from "../domain/ids";
import { investmentNameSchema } from "../domain/schemas";
import type { AssetPrice, Investment, InvestmentEntry } from "../domain/types";
import {
  INVESTMENT_ENTRY_KIND_LABEL,
  INVESTMENT_PRODUCT_LABEL,
  INVESTMENT_PROVIDER_LABEL,
} from "../investments/labels";
import { formatQtyMilli } from "../investments/position";
import {
  ASSET_PRICE_DISPLAY_COLUMNS,
  INVESTMENT_DISPLAY_COLUMNS,
  INVESTMENT_ENTRY_DISPLAY_COLUMNS,
} from "../sheets/specs";
import {
  cell,
  type DecodeResult,
  isBlank,
  Reader,
  type SheetCell,
} from "./codec-cells";
import { sameInstant } from "./instant";

export type InvestmentRecord = Investment;
export type InvestmentEntryRecord = InvestmentEntry;
export type AssetPriceRecord = AssetPrice;

/** What the investment display columns look up (final state of the cycle). */
export interface InvestmentDisplayLookup {
  /** Name of a position (soft-deleted ones included), undefined when unknown. */
  investmentName(id: string): string | undefined;
}

const NO_LOOKUP: InvestmentDisplayLookup = {
  investmentName: () => undefined,
};

// ---------------------------------------------------------------------------
// content equality (timestamps compared as instants)

export function investmentContentEqual(
  a: InvestmentRecord,
  b: InvestmentRecord,
): boolean {
  return (
    a.id === b.id &&
    a.asset === b.asset &&
    a.product === b.product &&
    a.provider === b.provider &&
    a.name === b.name &&
    a.note === b.note &&
    a.sortOrder === b.sortOrder &&
    a.origin === b.origin &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function investmentEntryContentEqual(
  a: InvestmentEntryRecord,
  b: InvestmentEntryRecord,
): boolean {
  return (
    a.id === b.id &&
    a.investmentId === b.investmentId &&
    a.kind === b.kind &&
    a.qtyMilli === b.qtyMilli &&
    a.amount === b.amount &&
    a.note === b.note &&
    a.origin === b.origin &&
    sameInstant(a.occurredAt, b.occurredAt) &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function assetPriceContentEqual(
  a: AssetPriceRecord,
  b: AssetPriceRecord,
): boolean {
  return (
    a.id === b.id &&
    a.provider === b.provider &&
    a.product === b.product &&
    a.date === b.date &&
    a.buy === b.buy &&
    a.sell === b.sell &&
    a.origin === b.origin &&
    sameInstant(a.fetchedAt, b.fetchedAt) &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

// ---------------------------------------------------------------------------
// encode

export function encodeInvestmentRow(i: InvestmentRecord): SheetCell[] {
  const values: Record<InvestmentSyncColumn, string | number | null> = {
    id: i.id,
    asset: i.asset,
    product: i.product,
    provider: i.provider,
    name: i.name,
    note: i.note,
    sort_order: i.sortOrder,
    updated_at: i.updatedAt,
    deleted_at: i.deletedAt,
    origin: i.origin,
  };
  return [
    i.name,
    INVESTMENT_PRODUCT_LABEL[i.product],
    INVESTMENT_PROVIDER_LABEL[i.provider],
    ...INVESTMENT_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeInvestmentEntryRow(
  e: InvestmentEntryRecord,
  lookup: InvestmentDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<InvestmentEntrySyncColumn, string | number | null> = {
    id: e.id,
    investment_id: e.investmentId,
    kind: e.kind,
    qty_milli: e.qtyMilli,
    amount: e.amount,
    occurred_at: e.occurredAt,
    note: e.note,
    updated_at: e.updatedAt,
    deleted_at: e.deletedAt,
    origin: e.origin,
  };
  return [
    lookup.investmentName(e.investmentId) ?? "",
    `${INVESTMENT_ENTRY_KIND_LABEL[e.kind]} ${formatQtyMilli(e.qtyMilli)}`,
    e.amount,
    ...INVESTMENT_ENTRY_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeAssetPriceRow(p: AssetPriceRecord): SheetCell[] {
  const values: Record<AssetPriceSyncColumn, string | number | null> = {
    id: p.id,
    provider: p.provider,
    product: p.product,
    date: p.date,
    buy: p.buy,
    sell: p.sell,
    fetched_at: p.fetchedAt,
    updated_at: p.updatedAt,
    deleted_at: p.deletedAt,
    origin: p.origin,
  };
  return [
    p.date,
    `${INVESTMENT_PROVIDER_LABEL[p.provider]} · ${INVESTMENT_PRODUCT_LABEL[p.product]}`,
    p.buy,
    ...ASSET_PRICE_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

// ---------------------------------------------------------------------------
// decode

/** Blank row, or a row with only display cells (hand-typed) → malformed. */
function preCheck(
  cells: readonly unknown[],
  offset: number,
): DecodeResult<never> | null {
  if (isBlank(cells)) return { kind: "blank" };
  if (isBlank(cells.slice(offset))) {
    return {
      kind: "malformed",
      id: null,
      error: "machine columns D–M empty (hand-entered row is not synced)",
    };
  }
  return null;
}

const INVESTMENT_OFFSET = INVESTMENT_DISPLAY_COLUMNS.length;
const INVESTMENT_ENTRY_OFFSET = INVESTMENT_ENTRY_DISPLAY_COLUMNS.length;
const ASSET_PRICE_OFFSET = ASSET_PRICE_DISPLAY_COLUMNS.length;

export function decodeInvestmentRow(
  cells: readonly unknown[],
): DecodeResult<InvestmentRecord> {
  const pre = preCheck(cells, INVESTMENT_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, INVESTMENT_SYNC_COLUMNS, INVESTMENT_OFFSET);
  const id = r.uuid("id");
  const asset = r.oneOf("asset", INVESTMENT_ASSETS);
  const product = r.oneOf("product", INVESTMENT_PRODUCTS);
  const provider = r.oneOf("provider", INVESTMENT_PROVIDERS);
  if (
    (asset === "gold" && product.startsWith("silver_")) ||
    (asset === "silver" && !product.startsWith("silver_"))
  )
    r.errors.push("asset/product: invalid pair");
  const nameRaw = r.required("name");
  const name = investmentNameSchema.safeParse(nameRaw);
  if (nameRaw !== "" && !name.success) {
    r.errors.push(`name: invalid "${nameRaw}"`);
  }
  const note = r.note("note");
  const sortOrder = r.integer("sort_order", 0) ?? 0;
  if (sortOrder < 0) r.errors.push("sort_order: negative");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  const bad = r.malformed("id");
  if (bad !== null || !name.success) {
    return bad ?? { kind: "malformed", id, error: "invalid row" };
  }
  return {
    kind: "ok",
    record: {
      id,
      asset,
      product,
      provider,
      name: name.data,
      note,
      sortOrder,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeInvestmentEntryRow(
  cells: readonly unknown[],
): DecodeResult<InvestmentEntryRecord> {
  const pre = preCheck(cells, INVESTMENT_ENTRY_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(
    cells,
    INVESTMENT_ENTRY_SYNC_COLUMNS,
    INVESTMENT_ENTRY_OFFSET,
  );
  const id = r.uuid("id");
  const investmentId = r.uuid("investment_id");
  const kind = r.oneOf("kind", INVESTMENT_ENTRY_KINDS);
  const qtyMilli = r.positiveAmount("qty_milli");
  const amount = r.positiveAmount("amount");
  // Local queries compare occurred_at as +07:00 strings (like transactions).
  const occurredAt = r.vnInstant("occurred_at");
  const note = r.note("note");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: {
      id,
      investmentId,
      kind,
      qtyMilli,
      amount,
      occurredAt,
      note,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeAssetPriceRow(
  cells: readonly unknown[],
): DecodeResult<AssetPriceRecord> {
  const pre = preCheck(cells, ASSET_PRICE_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, ASSET_PRICE_SYNC_COLUMNS, ASSET_PRICE_OFFSET);
  const id = r.uuid("id");
  const provider = r.oneOf("provider", INVESTMENT_PROVIDERS);
  const product = r.oneOf("product", INVESTMENT_PRODUCTS);
  const date = r.date("date");
  const buy = r.positiveAmount("buy");
  const sell = r.positiveAmount("sell");
  if (buy > 0 && sell > 0 && buy > sell) {
    r.errors.push(`buy: above sell (${buy} > ${sell})`);
  }
  const fetchedAt = r.instant("fetched_at");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  if (r.errors.length === 0 && id !== assetPriceId(provider, product, date)) {
    r.errors.push("id: not the deterministic id of (provider, product, date)");
  }
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: {
      id,
      provider,
      product,
      date,
      buy,
      sell,
      fetchedAt,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}
