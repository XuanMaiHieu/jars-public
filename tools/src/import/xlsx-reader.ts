import { readSheet } from "read-excel-file/node";

/** One data row of the legacy export, cells untouched (header row dropped). */
export interface RawRow {
  /** 1-based spreadsheet row number (header = 1, first data row = 2). */
  rowNumber: number;
  date: unknown;
  category: unknown;
  note: unknown;
  amount: unknown;
}

export const EXPECTED_HEADER = ["Ngày", "Phân loại", "Ghi chú", "Số tiền"];

/**
 * Read the first sheet (`Data`) of a legacy bookkeeping export.
 * Throws when the header does not match: the file is not what we expect.
 */
export async function readLegacyXlsx(path: string): Promise<RawRow[]> {
  const sheet: unknown[][] = await readSheet(path);
  const [header, ...rest] = sheet;
  const got = (header ?? []).slice(0, EXPECTED_HEADER.length);
  if (EXPECTED_HEADER.some((h, i) => got[i] !== h)) {
    throw new Error(
      `Unexpected header: ${JSON.stringify(got)}; expected ${JSON.stringify(EXPECTED_HEADER)}`,
    );
  }
  const rows: RawRow[] = [];
  rest.forEach((cells, i) => {
    if (cells.every((c) => c === null || c === undefined || c === "")) return;
    rows.push({
      rowNumber: i + 2,
      date: cells[0],
      category: cells[1],
      note: cells[2],
      amount: cells[3],
    });
  });
  return rows;
}
