/**
 * Sheet row ⇄ record (sync-protocol §2).
 *
 * Column layout = `TRANSACTIONS_TAB` / `CATEGORIES_TAB` in `../sheets/specs`:
 * - `transactions` tab: A–D display (written, never read), E–L machine
 *   columns in `TRANSACTION_SYNC_COLUMNS` order.
 * - `categories` tab: `CATEGORY_SYNC_COLUMNS` order.
 * - `balance_checkpoints` tab: A–C display (written, never read), D–J
 *   machine columns in `CHECKPOINT_SYNC_COLUMNS` order (ADR 17).
 *
 * Decoding is defensive: the Sheets values API drops trailing empty cells
 * (rows are ragged, an empty row is `[]`), and with UNFORMATTED_VALUE
 * numbers arrive as JS numbers while hand-typed cells may be strings.
 * Missing / empty cells are null. Fully empty rows are skipped.
 */
import {
  CATEGORY_SYNC_COLUMNS,
  CATEGORY_TYPES,
  type CategorySyncColumn,
  type CategoryType,
  CHECKPOINT_SYNC_COLUMNS,
  type CheckpointSyncColumn,
  RECORD_ORIGINS,
  type RecordOrigin,
  TRANSACTION_SYNC_COLUMNS,
  type TransactionSyncColumn,
} from "@jars/db";
import {
  categoryColorSchema,
  categoryIconSchema,
  categoryNameSchema,
  NOTE_MAX_LENGTH,
} from "../domain/schemas";
import {
  CHECKPOINT_DISPLAY_COLUMNS,
  TRANSACTION_DISPLAY_COLUMNS,
} from "../sheets/specs";
import { formatVnDate, toVnIso } from "../time";
import {
  cell,
  type DecodedTab,
  type DecodeResult,
  decodeTab,
  isBlank,
  Reader,
  type SheetCell,
} from "./codec-cells";
import type {
  CategoryRecord,
  CheckpointRecord,
  TransactionRecord,
} from "./sync-types";

export type { DecodedTab, DecodeResult, SheetCell } from "./codec-cells";

// Tab headers come from `../sheets/specs` (single source of truth).
const TXN_MACHINE_OFFSET = TRANSACTION_DISPLAY_COLUMNS.length;
const CP_MACHINE_OFFSET = CHECKPOINT_DISPLAY_COLUMNS.length;

/** First data row (row 1 is the header). */
export const FIRST_DATA_ROW_INDEX = 2;

// ---------------------------------------------------------------------------
// encode

export function encodeCategoryRow(c: CategoryRecord): SheetCell[] {
  const values: Record<CategorySyncColumn, string | number | null> = {
    id: c.id,
    name: c.name,
    type: c.type,
    icon: c.icon,
    color: c.color,
    sort_order: c.sortOrder,
    updated_at: c.updatedAt,
    deleted_at: c.deletedAt,
    origin: c.origin,
  };
  return CATEGORY_SYNC_COLUMNS.map((col) => cell(values[col]));
}

/** Display date `dd/MM/yyyy HH:mm` in Vietnam time. */
export function formatSheetDate(iso: string): string {
  return `${formatVnDate(iso, "short")} ${formatVnDate(iso, "time")}`;
}

/**
 * `category` gives the display name and the sign of column D (expense
 * negative, income positive). Unknown category → empty name, unsigned amount.
 */
export function encodeTransactionRow(
  t: TransactionRecord,
  category: { name: string; type: CategoryType } | undefined,
): SheetCell[] {
  const signed =
    category === undefined
      ? t.amount
      : category.type === "expense"
        ? -t.amount
        : t.amount;
  const values: Record<TransactionSyncColumn, string | number | null> = {
    id: t.id,
    category_id: t.categoryId,
    occurred_at: t.occurredAt,
    amount: t.amount,
    updated_at: t.updatedAt,
    deleted_at: t.deletedAt,
    origin: t.origin,
    note: t.note,
  };
  return [
    formatSheetDate(t.occurredAt),
    category?.name ?? "",
    t.note ?? "",
    signed,
    ...TRANSACTION_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

/** A–C display (date, signed amount, note), then D–J machine columns. */
export function encodeCheckpointRow(c: CheckpointRecord): SheetCell[] {
  const values: Record<CheckpointSyncColumn, string | number | null> = {
    id: c.id,
    at: c.at,
    amount: c.amount,
    updated_at: c.updatedAt,
    deleted_at: c.deletedAt,
    origin: c.origin,
    note: c.note,
  };
  return [
    formatSheetDate(c.at),
    c.amount,
    c.note ?? "",
    ...CHECKPOINT_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

// ---------------------------------------------------------------------------
// decode

export function decodeCategoryRow(
  cells: readonly unknown[],
): DecodeResult<CategoryRecord> {
  if (isBlank(cells)) return { kind: "blank" };
  const r = new Reader(cells, CATEGORY_SYNC_COLUMNS, 0);
  const id = r.uuid("id");
  const nameRaw = r.required("name");
  const nameParsed = categoryNameSchema.safeParse(nameRaw);
  if (nameRaw !== "" && !nameParsed.success) {
    r.errors.push(`name: invalid "${nameRaw}"`);
  }
  const type = r.oneOf("type", CATEGORY_TYPES);
  const icon = r.text("icon");
  if (icon !== null && !categoryIconSchema.safeParse(icon).success) {
    r.errors.push(`icon: invalid "${icon}"`);
  }
  const color = r.text("color");
  if (color !== null && !categoryColorSchema.safeParse(color).success) {
    r.errors.push(`color: invalid "${color}"`);
  }
  const sortOrder = r.integer("sort_order", 0) ?? 0;
  if (sortOrder < 0) r.errors.push("sort_order: negative");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.oneOf<RecordOrigin>("origin", RECORD_ORIGINS);
  if (r.errors.length > 0 || !nameParsed.success) {
    return {
      kind: "malformed",
      id: r.text("id"),
      error: r.errors.join("; "),
    };
  }
  return {
    kind: "ok",
    record: {
      id,
      name: nameParsed.data,
      type,
      icon,
      color,
      sortOrder,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeTransactionRow(
  cells: readonly unknown[],
): DecodeResult<TransactionRecord> {
  if (isBlank(cells)) return { kind: "blank" };
  const machine = cells.slice(TXN_MACHINE_OFFSET);
  if (isBlank(machine)) {
    return {
      kind: "malformed",
      id: null,
      error: "machine columns E–L empty (hand-entered row is not synced)",
    };
  }
  const r = new Reader(cells, TRANSACTION_SYNC_COLUMNS, TXN_MACHINE_OFFSET);
  const id = r.uuid("id");
  const categoryId = r.uuid("category_id");
  const occurredRaw = r.required("occurred_at");
  let occurredAt = "";
  if (occurredRaw !== "") {
    try {
      // Local month queries compare occurred_at as +07:00 strings.
      occurredAt = toVnIso(occurredRaw);
    } catch {
      r.errors.push(`occurred_at: not an ISO instant "${occurredRaw}"`);
    }
  }
  const parsedAmount = r.integer("amount", null);
  if (parsedAmount !== null && parsedAmount <= 0) {
    r.errors.push(`amount: must be > 0 (got ${parsedAmount})`);
  }
  const amount = parsedAmount ?? 0;
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.oneOf<RecordOrigin>("origin", RECORD_ORIGINS);
  const note = r.text("note");
  if (note !== null && note.length > NOTE_MAX_LENGTH) {
    r.errors.push(`note: longer than ${NOTE_MAX_LENGTH}`);
  }
  if (r.errors.length > 0) {
    return {
      kind: "malformed",
      id: r.text("id"),
      error: r.errors.join("; "),
    };
  }
  return {
    kind: "ok",
    record: {
      id,
      occurredAt,
      categoryId,
      amount,
      note,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeCheckpointRow(
  cells: readonly unknown[],
): DecodeResult<CheckpointRecord> {
  if (isBlank(cells)) return { kind: "blank" };
  if (isBlank(cells.slice(CP_MACHINE_OFFSET))) {
    return {
      kind: "malformed",
      id: null,
      error: "machine columns D–J empty (hand-entered row is not synced)",
    };
  }
  const r = new Reader(cells, CHECKPOINT_SYNC_COLUMNS, CP_MACHINE_OFFSET);
  const id = r.uuid("id");
  const atRaw = r.required("at");
  let at = "";
  if (atRaw !== "") {
    try {
      // Balance queries compare `at` with occurred_at as +07:00 strings.
      at = toVnIso(atRaw);
    } catch {
      r.errors.push(`at: not an ISO instant "${atRaw}"`);
    }
  }
  // Any safe integer: a checkpoint may be zero or negative.
  const amount = r.integer("amount", null) ?? 0;
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.oneOf<RecordOrigin>("origin", RECORD_ORIGINS);
  const note = r.text("note");
  if (note !== null && note.length > NOTE_MAX_LENGTH) {
    r.errors.push(`note: longer than ${NOTE_MAX_LENGTH}`);
  }
  if (r.errors.length > 0) {
    return { kind: "malformed", id: r.text("id"), error: r.errors.join("; ") };
  }
  return {
    kind: "ok",
    record: { id, at, amount, note, updatedAt, deletedAt, origin },
  };
}

/** Decode the data rows (header excluded) of the `categories` tab. */
export function decodeCategoryTab(
  dataRows: readonly (readonly unknown[])[],
  firstRowIndex: number = FIRST_DATA_ROW_INDEX,
): DecodedTab<CategoryRecord> {
  return decodeTab("categories", dataRows, firstRowIndex, decodeCategoryRow);
}

/** Decode the data rows (header excluded) of the `transactions` tab. */
export function decodeTransactionTab(
  dataRows: readonly (readonly unknown[])[],
  firstRowIndex: number = FIRST_DATA_ROW_INDEX,
): DecodedTab<TransactionRecord> {
  return decodeTab(
    "transactions",
    dataRows,
    firstRowIndex,
    decodeTransactionRow,
  );
}

/** Decode the data rows (header excluded) of the `balance_checkpoints` tab. */
export function decodeCheckpointTab(
  dataRows: readonly (readonly unknown[])[],
  firstRowIndex: number = FIRST_DATA_ROW_INDEX,
): DecodedTab<CheckpointRecord> {
  return decodeTab(
    "balance_checkpoints",
    dataRows,
    firstRowIndex,
    decodeCheckpointRow,
  );
}
