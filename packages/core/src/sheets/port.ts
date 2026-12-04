import type { TabSpec } from "./specs";

/** A cell as returned with `valueRenderOption=UNFORMATTED_VALUE` (empty trailing cells are omitted by Google). */
export type CellValue = string | number | boolean;
export type Row = readonly CellValue[];

export interface RangeValues {
  /** A1 range as echoed by Google, e.g. `transactions!A1:L42`. */
  range: string;
  /** Ragged rows: trailing empty cells (and rows) are missing. [] when the range is empty. */
  values: CellValue[][];
}

export interface RangeUpdate {
  range: string;
  values: readonly Row[];
}

export interface EnsureTabsResult {
  /** Tabs that did not exist and were created (with header, frozen row 1). */
  created: string[];
  /** Tabs that existed but had an empty row 1; header written. */
  initialized: string[];
}

/**
 * Everything the sync runner needs from Google Sheets. All methods throw
 * `SheetsError` (see errors.ts). `ensureTabs` throws kind `HEADER_MISMATCH`
 * if a tab exists with a different non-empty header; nothing is modified then.
 */
export interface SheetsPort {
  /** One request; results are in the same order as `ranges`. */
  batchGet(ranges: readonly string[]): Promise<RangeValues[]>;
  /** One request (RAW). No-op for an empty list. */
  batchUpdate(data: readonly RangeUpdate[]): Promise<void>;
  /** Atomic append after the table (INSERT_ROWS, RAW). No-op for no rows. */
  append(range: string, rows: readonly Row[]): Promise<void>;
  ensureTabs(spec: readonly TabSpec[]): Promise<EnsureTabsResult>;
}
