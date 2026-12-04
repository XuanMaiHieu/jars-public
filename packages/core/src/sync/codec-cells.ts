/**
 * Cell-level helpers shared by every tab codec (`row-codec.ts`,
 * `lww-tables.ts`, `jar-codecs.ts`). Internal to the sync module: not re-exported by
 * `sync/index.ts` (only the types are, through `row-codec.ts`).
 *
 * Decoding is defensive: the Sheets values API drops trailing empty cells
 * (rows are ragged, an empty row is `[]`), and with UNFORMATTED_VALUE
 * numbers arrive as JS numbers while hand-typed cells may be strings.
 * Missing / empty cells are null.
 */
import { RECORD_ORIGINS, type RecordOrigin } from "@jars/db";
import { dateSchema, NOTE_MAX_LENGTH, uuidSchema } from "../domain/schemas";
import { toVnIso } from "../time";
import { isValidInstant } from "./instant";
import type { MalformedRemoteRow, RemoteRow } from "./sync-types";

export type SheetCell = string | number;

export type DecodeResult<T> =
  | { kind: "ok"; record: T }
  | { kind: "blank" }
  | { kind: "malformed"; id: string | null; error: string };

export interface DecodedTab<T> {
  rows: RemoteRow<T>[];
  malformed: MalformedRemoteRow[];
}

export function cell(v: string | number | null): SheetCell {
  return v ?? "";
}

/** Normalised text of a cell: trimmed, empty / missing → null. */
export function cellText(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v === "string") {
    const t = v.trim();
    return t === "" ? null : t;
  }
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NaN";
  if (typeof v === "boolean") return String(v);
  return "[unsupported cell]";
}

export function isBlank(cells: readonly unknown[]): boolean {
  return cells.every((c) => cellText(c) === null);
}

export class Reader<C extends string> {
  readonly errors: string[] = [];
  constructor(
    private readonly cells: readonly unknown[],
    private readonly columns: readonly C[],
    private readonly offset: number,
  ) {}

  raw(col: C): unknown {
    // Ragged rows: a missing index is simply an empty cell.
    return this.cells[this.offset + this.columns.indexOf(col)];
  }

  text(col: C): string | null {
    return cellText(this.raw(col));
  }

  required(col: C): string {
    const v = this.text(col);
    if (v === null) {
      this.errors.push(`${col}: empty`);
      return "";
    }
    return v;
  }

  uuid(col: C): string {
    const v = this.required(col);
    if (v !== "" && !uuidSchema.safeParse(v).success) {
      this.errors.push(`${col}: not a UUID "${v}"`);
    }
    return v;
  }

  optionalUuid(col: C): string | null {
    const v = this.text(col);
    if (v !== null && !uuidSchema.safeParse(v).success) {
      this.errors.push(`${col}: not a UUID "${v}"`);
    }
    return v;
  }

  instant(col: C): string {
    const v = this.required(col);
    if (v !== "" && !isValidInstant(v)) {
      this.errors.push(`${col}: not an ISO instant "${v}"`);
    }
    return v;
  }

  optionalInstant(col: C): string | null {
    const v = this.text(col);
    if (v !== null && !isValidInstant(v)) {
      this.errors.push(`${col}: not an ISO instant "${v}"`);
    }
    return v;
  }

  /** Required instant normalised to `+07:00` (string-compared locally). */
  vnInstant(col: C): string {
    const raw = this.required(col);
    if (raw === "") return "";
    try {
      return toVnIso(raw);
    } catch {
      this.errors.push(`${col}: not an ISO instant "${raw}"`);
      return "";
    }
  }

  /** Required `YYYY-MM-DD` calendar date. */
  date(col: C): string {
    const v = this.required(col);
    if (v !== "" && !dateSchema.safeParse(v).success) {
      this.errors.push(`${col}: not a date YYYY-MM-DD "${v}"`);
    }
    return v;
  }

  optionalDate(col: C): string | null {
    const v = this.text(col);
    if (v !== null && !dateSchema.safeParse(v).success) {
      this.errors.push(`${col}: not a date YYYY-MM-DD "${v}"`);
    }
    return v;
  }

  /** Safe integer from a JS number or a plain digit string; null = error. */
  integer(col: C, fallback: number | null): number | null {
    const raw = this.raw(col);
    let n: number;
    if (typeof raw === "number") {
      n = raw;
    } else {
      const t = cellText(raw);
      if (t === null) {
        if (fallback !== null) return fallback;
        this.errors.push(`${col}: empty`);
        return null;
      }
      n = /^[+-]?\d+$/.test(t) ? Number(t) : Number.NaN;
    }
    if (!Number.isSafeInteger(n)) {
      this.errors.push(`${col}: not an integer "${String(raw)}"`);
      return null;
    }
    return n;
  }

  /** Optional safe integer: empty → null, anything else must be an integer. */
  optionalInteger(col: C): number | null {
    if (cellText(this.raw(col)) === null) return null;
    return this.integer(col, null);
  }

  /** Signed integer VND ≠ 0 (required). 0 when invalid (an error is recorded). */
  nonZeroAmount(col: C): number {
    const n = this.integer(col, null);
    if (n === 0) this.errors.push(`${col}: must be ≠ 0`);
    return n ?? 0;
  }

  /** Integer VND > 0 (required). 0 when invalid (an error is recorded). */
  positiveAmount(col: C): number {
    const n = this.integer(col, null);
    if (n !== null && n <= 0) {
      this.errors.push(`${col}: must be > 0 (got ${n})`);
    }
    return n ?? 0;
  }

  oneOf<V extends string>(col: C, allowed: readonly V[]): V {
    const v = this.required(col);
    if (v !== "" && !(allowed as readonly string[]).includes(v)) {
      this.errors.push(`${col}: unexpected "${v}"`);
    }
    return v as V;
  }

  origin(col: C): RecordOrigin {
    return this.oneOf<RecordOrigin>(col, RECORD_ORIGINS);
  }

  /** Optional note, ≤ NOTE_MAX_LENGTH. */
  note(col: C): string | null {
    const v = this.text(col);
    if (v !== null && v.length > NOTE_MAX_LENGTH) {
      this.errors.push(`${col}: longer than ${NOTE_MAX_LENGTH}`);
    }
    return v;
  }

  /** `{ kind: "malformed" }` with the raw id cell, or null when no error. */
  malformed(
    idCol: C,
  ): { kind: "malformed"; id: string | null; error: string } | null {
    if (this.errors.length === 0) return null;
    return {
      kind: "malformed",
      id: this.text(idCol),
      error: this.errors.join("; "),
    };
  }
}

export function decodeTab<T>(
  table: MalformedRemoteRow["table"],
  dataRows: readonly (readonly unknown[])[],
  firstRowIndex: number,
  decode: (cells: readonly unknown[]) => DecodeResult<T>,
): DecodedTab<T> {
  const out: DecodedTab<T> = { rows: [], malformed: [] };
  dataRows.forEach((cells, i) => {
    const rowIndex = firstRowIndex + i;
    const d = decode(cells);
    if (d.kind === "ok") out.rows.push({ rowIndex, record: d.record });
    else if (d.kind === "malformed") {
      out.malformed.push({ table, rowIndex, id: d.id, error: d.error });
    }
  });
  return out;
}
