/**
 * In-memory fake Google Sheet implementing `SheetsPort` (task S-03).
 *
 * Mirrors the observable behaviour of `createGoogleSheets` (google-sheets.ts):
 * ragged reads with UNFORMATTED_VALUE semantics, RAW writes, atomic append
 * after the last non-empty row, `ensureTabs` create / initialize /
 * HEADER_MISMATCH, no request for empty inputs. On top of that: fault
 * injection, "owner edits the sheet by hand" helpers, and a call log so tests
 * can assert request counts against the quota (sync-protocol §4).
 *
 * Pure TS, no Node API (packages/core rule).
 */
import { errorFromSheetsStatus, SheetsError } from "./errors";
import type {
  CellValue,
  EnsureTabsResult,
  RangeUpdate,
  RangeValues,
  Row,
  SheetsPort,
} from "./port";
import type { TabSpec } from "./specs";

export type FakeOp = "batchGet" | "batchUpdate" | "append" | "ensureTabs";
export type InjectedErrorKind =
  | "NETWORK"
  | "RATE_LIMIT"
  | "AUTH"
  | "SERVER"
  | "BAD_RESPONSE";

export interface FailNextOptions {
  op: FakeOp;
  kind: InjectedErrorKind;
  /**
   * Simulate a lost response: the write IS applied, then the error is thrown
   * (client timed out after Google processed the request). Only meaningful
   * for `batchUpdate` / `append`. Default false: nothing is applied.
   */
  applyBeforeFail?: boolean;
}

export interface PartialWriteOptions {
  /** Apply the first `applyUpdates` entries of the next `batchUpdate`, then throw. */
  applyUpdates: number;
  /** Default NETWORK. */
  kind?: InjectedErrorKind;
}

export interface FakeCall {
  op: FakeOp;
  /** Ranges as passed by the caller (append: the single range). */
  ranges: string[];
  /** HTTP requests this call cost, split by kind (ensureTabs costs several). */
  reads: number;
  writes: number;
  /** Set when the call threw. */
  failed?: string;
  /** append only: 1-based sheet rows that were written (Google returns nothing; the real port returns void). */
  appendedRows?: number[];
}

export interface FakeSheetsOptions {
  /**
   * Pre-existing tabs: title -> rows (row 1 = header). Use to start from a
   * sheet with a wrong header, hand-typed rows, ...
   */
  tabs?: Record<string, readonly (readonly CellValue[])[]>;
}

export interface FakeSheets extends SheetsPort {
  // --- fault injection -------------------------------------------------
  /** The next call of `op` throws a SheetsError of `kind` (FIFO if queued repeatedly). */
  failNext(opts: FailNextOptions): void;
  /** The next `batchUpdate` applies some updates, then throws: a crash mid-write. */
  failAfterPartialWrite(opts: PartialWriteOptions): void;
  /** Drop queued faults. */
  clearFaults(): void;

  // --- the owner edits the sheet by hand --------------------------------
  /** Set one cell by A1 (`"E5"`). `null` clears it. Creates the tab if missing. */
  editCell(tab: string, a1: string, value: CellValue | null): void;
  /** Delete a row (1-based) and shift the rows below up, like Sheets' "Delete row". */
  deleteRow(tab: string, row: number): void;
  /**
   * Sort the data rows (row 2+, header stays) by a 1-based column or a
   * comparator on the ragged rows. Blank rows go last. Stable.
   */
  sortRows(
    tab: string,
    by?: number | ((a: Row, b: Row) => number),
    opts?: { descending?: boolean },
  ): void;

  // --- inspection (not part of SheetsPort) ------------------------------
  tabTitles(): string[];
  /** Ragged copy of every row of a tab, header included ([] if tab unknown). */
  rows(tab: string): CellValue[][];
  /** 1-based index of the last non-empty row (0 if none or unknown tab). */
  lastRow(tab: string): number;
  /** Every call so far, in order (including failed ones). */
  readonly calls: readonly FakeCall[];
  /** Total HTTP requests so far (or since `resetCalls`). */
  requestCount(): { reads: number; writes: number; total: number };
  resetCalls(): void;
}

// ---------------------------------------------------------------------------
// A1 handling

function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

interface ParsedRange {
  tab: string;
  /** 1-based, inclusive. `null` = open ended. */
  c1: number;
  c2: number | null;
  r1: number;
  r2: number | null;
  /** True for a single cell (`A5`): values may overflow the range. */
  single: boolean;
}

function badRange(range: string): SheetsError {
  return new SheetsError(
    "BAD_RESPONSE",
    `${range}: HTTP 400 (INVALID_ARGUMENT: Unable to parse range)`,
    { status: 400 },
  );
}

function splitTab(range: string): { tab: string; rest: string } {
  if (range.startsWith("'")) {
    let i = 1;
    let tab = "";
    for (;;) {
      if (i >= range.length) throw badRange(range);
      const ch = range[i];
      if (ch === "'") {
        if (range[i + 1] === "'") {
          tab += "'";
          i += 2;
          continue;
        }
        i += 1;
        break;
      }
      tab += ch;
      i += 1;
    }
    if (i === range.length) return { tab, rest: "" };
    if (range[i] !== "!") throw badRange(range);
    return { tab, rest: range.slice(i + 1) };
  }
  const bang = range.lastIndexOf("!");
  if (bang < 0) return { tab: range, rest: "" };
  return { tab: range.slice(0, bang), rest: range.slice(bang + 1) };
}

/** Supports `A:L`, `A1:L5`, `A2:L`, `1:1`, `A5`, and a bare tab. */
function parseRange(range: string): ParsedRange {
  const { tab, rest } = splitTab(range);
  if (tab === "") throw badRange(range);
  if (rest === "") {
    return { tab, c1: 1, c2: null, r1: 1, r2: null, single: false };
  }
  let m = /^([A-Za-z]+):([A-Za-z]+)$/.exec(rest);
  if (m?.[1] && m[2]) {
    return {
      tab,
      c1: colIndex(m[1]),
      c2: colIndex(m[2]),
      r1: 1,
      r2: null,
      single: false,
    };
  }
  m = /^(\d+):(\d+)$/.exec(rest);
  if (m?.[1] && m[2]) {
    return {
      tab,
      c1: 1,
      c2: null,
      r1: Number(m[1]),
      r2: Number(m[2]),
      single: false,
    };
  }
  m = /^([A-Za-z]+)(\d+):([A-Za-z]+)(\d*)$/.exec(rest);
  if (m?.[1] && m[2] && m[3]) {
    return {
      tab,
      c1: colIndex(m[1]),
      c2: colIndex(m[3]),
      r1: Number(m[2]),
      r2: m[4] ? Number(m[4]) : null,
      single: false,
    };
  }
  m = /^([A-Za-z]+)(\d+)$/.exec(rest);
  if (m?.[1] && m[2]) {
    const c = colIndex(m[1]);
    const r = Number(m[2]);
    return { tab, c1: c, c2: c, r1: r, r2: r, single: true };
  }
  throw badRange(range);
}

function letters(n: number): string {
  let s = "";
  let x = n;
  while (x > 0) {
    s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s;
}

// ---------------------------------------------------------------------------

const isEmptyCell = (v: CellValue | undefined): boolean =>
  v === undefined || v === "";

function trimRow(row: readonly CellValue[]): CellValue[] {
  let end = row.length;
  while (end > 0 && isEmptyCell(row[end - 1])) end -= 1;
  return row.slice(0, end);
}

function lastNonEmpty(grid: readonly (readonly CellValue[])[]): number {
  for (let i = grid.length - 1; i >= 0; i--) {
    const row = grid[i];
    if (row && trimRow(row).length > 0) return i + 1;
  }
  return 0;
}

export function createFakeSheets(opts: FakeSheetsOptions = {}): FakeSheets {
  /** title -> dense rows; "" = empty cell. */
  const grids = new Map<string, CellValue[][]>();
  const calls: FakeCall[] = [];
  const failQueue: FailNextOptions[] = [];
  const partialQueue: PartialWriteOptions[] = [];

  for (const [title, rows] of Object.entries(opts.tabs ?? {})) {
    grids.set(
      title,
      rows.map((r) => [...r]),
    );
  }

  function grid(tab: string, range: string): CellValue[][] {
    const g = grids.get(tab);
    if (!g) {
      throw new SheetsError(
        "BAD_RESPONSE",
        `${range}: HTTP 400 (INVALID_ARGUMENT: Unable to parse range: ${range})`,
        { status: 400 },
      );
    }
    return g;
  }

  function setCell(g: CellValue[][], r: number, c: number, v: CellValue): void {
    while (g.length < r) g.push([]);
    const row = g[r - 1] as CellValue[];
    while (row.length < c) row.push("");
    row[c - 1] = v;
  }

  function injected(
    op: FakeOp,
    kind: InjectedErrorKind,
    what: string,
  ): SheetsError {
    switch (kind) {
      case "NETWORK":
        return new SheetsError(
          "NETWORK",
          `${what}: không kết nối được tới Google.`,
          { cause: new Error(`fake: injected network failure in ${op}`) },
        );
      case "RATE_LIMIT":
        return errorFromSheetsStatus(429, what, "RESOURCE_EXHAUSTED");
      case "AUTH":
        return errorFromSheetsStatus(401, what, "UNAUTHENTICATED");
      case "SERVER":
        return errorFromSheetsStatus(503, what, "UNAVAILABLE");
      case "BAD_RESPONSE":
        return new SheetsError(
          "BAD_RESPONSE",
          `${what}: phản hồi không hợp lệ (fake: injected).`,
        );
    }
  }

  /** Pops a queued fault for `op`, if any. */
  function takeFault(op: FakeOp): FailNextOptions | undefined {
    const i = failQueue.findIndex((f) => f.op === op);
    if (i < 0) return undefined;
    return failQueue.splice(i, 1)[0];
  }

  function record(call: FakeCall): FakeCall {
    calls.push(call);
    return call;
  }

  // -- port ---------------------------------------------------------------

  async function batchGet(ranges: readonly string[]): Promise<RangeValues[]> {
    if (ranges.length === 0) return [];
    const call = record({
      op: "batchGet",
      ranges: [...ranges],
      reads: 1,
      writes: 0,
    });
    const fault = takeFault("batchGet");
    if (fault) {
      call.failed = fault.kind;
      throw injected("batchGet", fault.kind, "batchGet");
    }
    try {
      return ranges.map((r) => readRange(r));
    } catch (e) {
      call.failed = e instanceof SheetsError ? e.kind : "ERROR";
      throw e;
    }
  }

  function readRange(range: string): RangeValues {
    const p = parseRange(range);
    const g = grid(p.tab, range);
    const lastRow = lastNonEmpty(g);
    const r2 = p.r2 === null ? Math.max(lastRow, p.r1) : p.r2;
    const rows: CellValue[][] = [];
    for (let r = p.r1; r <= r2; r++) {
      const src = g[r - 1] ?? [];
      const slice = src.slice(p.c1 - 1, p.c2 === null ? undefined : p.c2);
      rows.push(trimRow(slice));
    }
    // fully empty trailing rows are omitted (interior empty rows stay [])
    while (rows.length > 0 && (rows[rows.length - 1] ?? []).length === 0) {
      rows.pop();
    }
    const width = Math.max(
      1,
      p.c2 === null
        ? g.reduce((w, row) => Math.max(w, trimRow(row).length), p.c1)
        : p.c2,
    );
    // Google echoes the clipped range; Sheets-specific padding (grid size) not modelled.
    const echoRows = Math.max(
      1,
      p.r2 === null ? Math.max(lastRow, p.r1) : p.r2,
    );
    return {
      range: `${p.tab}!${letters(p.c1)}${p.r1}:${letters(width)}${echoRows}`,
      values: rows,
    };
  }

  function applyUpdates(updates: readonly RangeUpdate[]): void {
    // Validate everything first: a bad range fails the whole request before any write.
    const parsed = updates.map((u) => {
      const p = parseRange(u.range);
      const g = grid(p.tab, u.range);
      if (!p.single) {
        const maxRows = p.r2 === null ? Infinity : p.r2 - p.r1 + 1;
        const maxCols = p.c2 === null ? Infinity : p.c2 - p.c1 + 1;
        if (
          u.values.length > maxRows ||
          u.values.some((row) => row.length > maxCols)
        ) {
          throw new SheetsError(
            "BAD_RESPONSE",
            `batchUpdate: HTTP 400 (INVALID_ARGUMENT: values exceed range ${u.range})`,
            { status: 400 },
          );
        }
      }
      return { p, g, u };
    });
    for (const { p, g, u } of parsed) {
      u.values.forEach((row, ri) => {
        row.forEach((v, ci) => {
          setCell(g, p.r1 + ri, p.c1 + ci, v);
        });
      });
    }
  }

  async function batchUpdate(data: readonly RangeUpdate[]): Promise<void> {
    if (data.length === 0) return;
    const call = record({
      op: "batchUpdate",
      ranges: data.map((d) => d.range),
      reads: 0,
      writes: 1,
    });
    const fault = takeFault("batchUpdate");
    const pi = partialQueue.shift();
    try {
      if (pi) {
        applyUpdates(data.slice(0, pi.applyUpdates));
        throw injected("batchUpdate", pi.kind ?? "NETWORK", "batchUpdate");
      }
      if (fault) {
        if (fault.applyBeforeFail) applyUpdates(data);
        throw injected("batchUpdate", fault.kind, "batchUpdate");
      }
      applyUpdates(data);
    } catch (e) {
      call.failed = e instanceof SheetsError ? e.kind : "ERROR";
      throw e;
    }
  }

  /**
   * Google's table detection for `values.append` (INSERT_ROWS), as modelled
   * here: the table is the contiguous block of non-empty rows (within the
   * range's columns) that starts at the range's first row. If that row is
   * empty, the block starts at the first non-empty row below it; if there is
   * none, rows are written at the range's first row. New rows are INSERTED
   * right after the block, shifting every row below down (so appending with
   * `A:L` above a gap moves the rows under the gap).
   */
  function applyAppend(range: string, rows: readonly Row[]): number[] {
    const p = parseRange(range);
    const g = grid(p.tab, range);
    const empty = (r: number): boolean => {
      const row = g[r - 1] ?? [];
      return (
        trimRow(row.slice(p.c1 - 1, p.c2 === null ? undefined : p.c2))
          .length === 0
      );
    };
    let first = p.r1;
    while (first <= g.length && empty(first)) first += 1;
    let at: number;
    if (first > g.length) {
      at = p.r1;
    } else {
      let end = first;
      while (end + 1 <= g.length && !empty(end + 1)) end += 1;
      at = end + 1;
    }
    while (g.length < at - 1) g.push([]);
    const fresh = rows.map((row) => {
      const dense: CellValue[] = Array.from({ length: p.c1 - 1 }, () => "");
      dense.push(...row);
      return dense;
    });
    // INSERT_ROWS: rows at/after `at` move down. Trailing empty rows are not
    // "data": write over them instead of pushing them further down.
    const below = g.slice(at - 1);
    const keepBelow = below.some((r) => trimRow(r).length > 0);
    g.splice(at - 1, keepBelow ? 0 : below.length, ...fresh);
    return fresh.map((_, i) => at + i);
  }

  async function append(range: string, rows: readonly Row[]): Promise<void> {
    if (rows.length === 0) return;
    const call = record({ op: "append", ranges: [range], reads: 0, writes: 1 });
    const fault = takeFault("append");
    try {
      if (fault) {
        if (fault.applyBeforeFail) call.appendedRows = applyAppend(range, rows);
        throw injected("append", fault.kind, "append");
      }
      call.appendedRows = applyAppend(range, rows);
    } catch (e) {
      call.failed = e instanceof SheetsError ? e.kind : "ERROR";
      throw e;
    }
  }

  async function ensureTabs(
    specs: readonly TabSpec[],
  ): Promise<EnsureTabsResult> {
    const call = record({
      op: "ensureTabs",
      ranges: specs.map((s) => s.title),
      reads: 1,
      writes: 0,
    });
    const fault = takeFault("ensureTabs");
    try {
      if (fault) throw injected("ensureTabs", fault.kind, "ensureTabs");
      const present = specs.filter((s) => grids.has(s.title));
      const missing = specs.filter((s) => !grids.has(s.title));
      const emptyHeader: TabSpec[] = [];
      const headerUpgrades: { spec: TabSpec; oldLength: number }[] = [];
      if (present.length > 0) call.reads += 1;
      for (const spec of present) {
        const row = trimRow(grids.get(spec.title)?.[0] ?? []);
        if (row.length === 0) {
          emptyHeader.push(spec);
          continue;
        }
        const same =
          row.length === spec.header.length &&
          spec.header.every((h, c) => row[c] === h);
        const canAppend =
          spec.title === "jars" &&
          row.length < spec.header.length &&
          row[row.length - 1] === "origin" &&
          row.every((h, c) => h === spec.header[c]);
        if (canAppend) {
          headerUpgrades.push({ spec, oldLength: row.length });
          continue;
        }
        if (!same) {
          throw new SheetsError(
            "HEADER_MISMATCH",
            `Tab "${spec.title}" có header khác chuẩn. Mong đợi: [${spec.header.join(", ")}]; thực tế: [${row.join(", ")}]. Không tự sửa.`,
          );
        }
      }
      if (missing.length + emptyHeader.length + headerUpgrades.length > 0) {
        call.writes += 2; // structural batchUpdate + header values batchUpdate
        for (const s of missing) grids.set(s.title, []);
        for (const s of [...missing, ...emptyHeader]) {
          const g = grids.get(s.title) as CellValue[][];
          s.header.forEach((h, i) => {
            setCell(g, 1, i + 1, h);
          });
        }
        for (const { spec, oldLength } of headerUpgrades) {
          const g = grids.get(spec.title) as CellValue[][];
          spec.header.slice(oldLength).forEach((h, i) => {
            setCell(g, 1, oldLength + i + 1, h);
          });
        }
      }
      return {
        created: missing.map((s) => s.title),
        initialized: emptyHeader.map((s) => s.title),
      };
    } catch (e) {
      call.failed = e instanceof SheetsError ? e.kind : "ERROR";
      throw e;
    }
  }

  // -- test helpers ---------------------------------------------------------

  function tabGrid(tab: string): CellValue[][] {
    let g = grids.get(tab);
    if (!g) {
      g = [];
      grids.set(tab, g);
    }
    return g;
  }

  return {
    batchGet,
    batchUpdate,
    append,
    ensureTabs,

    failNext(o) {
      failQueue.push(o);
    },
    failAfterPartialWrite(o) {
      partialQueue.push(o);
    },
    clearFaults() {
      failQueue.length = 0;
      partialQueue.length = 0;
    },

    editCell(tab, a1, value) {
      const m = /^([A-Za-z]+)(\d+)$/.exec(a1);
      if (!m?.[1] || !m[2]) throw new Error(`editCell: bad A1 "${a1}"`);
      setCell(tabGrid(tab), Number(m[2]), colIndex(m[1]), value ?? "");
    },
    deleteRow(tab, row) {
      const g = tabGrid(tab);
      if (row >= 1 && row <= g.length) g.splice(row - 1, 1);
    },
    sortRows(tab, by = 1, o = {}) {
      const g = tabGrid(tab);
      const header = g.slice(0, 1);
      const data = g.slice(1);
      const blank = (r: CellValue[]) => trimRow(r).length === 0;
      const cmp =
        typeof by === "function"
          ? by
          : (a: Row, b: Row) => {
              const x = a[by - 1] ?? "";
              const y = b[by - 1] ?? "";
              if (typeof x === "number" && typeof y === "number") return x - y;
              return String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0;
            };
      const sign = o.descending ? -1 : 1;
      const filled = data
        .filter((r) => !blank(r))
        .map((r, i) => ({ r, i }))
        .sort((a, b) => sign * cmp(a.r, b.r) || a.i - b.i)
        .map((x) => x.r);
      const blanks = data.filter(blank);
      g.length = 0;
      g.push(...header, ...filled, ...blanks);
    },

    tabTitles: () => [...grids.keys()],
    rows: (tab) =>
      (grids.get(tab) ?? [])
        .map((r) => trimRow(r))
        .slice(0, lastNonEmpty(grids.get(tab) ?? [])),
    lastRow: (tab) => lastNonEmpty(grids.get(tab) ?? []),
    calls,
    requestCount() {
      const reads = calls.reduce((n, c) => n + c.reads, 0);
      const writes = calls.reduce((n, c) => n + c.writes, 0);
      return { reads, writes, total: reads + writes };
    },
    resetCalls() {
      calls.length = 0;
    },
  };
}
