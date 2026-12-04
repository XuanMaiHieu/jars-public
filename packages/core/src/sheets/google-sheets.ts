import { errorFromSheetsStatus, SheetsError } from "./errors";
import type { FetchLike } from "./fetch-like";
import type {
  CellValue,
  EnsureTabsResult,
  RangeUpdate,
  RangeValues,
  Row,
  SheetsPort,
} from "./port";
import type { TabSpec } from "./specs";
import type { TokenProvider } from "./token-provider";

const API = "https://sheets.googleapis.com/v4/spreadsheets";

export interface GoogleSheetsOptions {
  spreadsheetId: string;
  tokens: TokenProvider;
  fetch: FetchLike;
}

/** A1 sheet name, quoted so titles with spaces/quotes are safe. */
export function quoteTab(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

/** 1 -> A, 26 -> Z, 27 -> AA */
export function columnLetter(n: number): string {
  let s = "";
  let x = n;
  while (x > 0) {
    const r = (x - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isCell(v: unknown): v is CellValue {
  return (
    typeof v === "string" || typeof v === "number" || typeof v === "boolean"
  );
}

function bad(what: string, why: string): SheetsError {
  return new SheetsError(
    "BAD_RESPONSE",
    `${what}: phản hồi không hợp lệ (${why}).`,
  );
}

export function createGoogleSheets(opts: GoogleSheetsOptions): SheetsPort {
  const base = `${API}/${encodeURIComponent(opts.spreadsheetId)}`;

  async function call(
    what: string,
    method: "GET" | "POST",
    url: string,
    body?: unknown,
  ): Promise<unknown> {
    const token = await opts.tokens.getAccessToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    const init: {
      method: string;
      headers: Record<string, string>;
      body?: string;
    } = { method, headers };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await opts.fetch(url, init);
    } catch (cause) {
      throw new SheetsError(
        "NETWORK",
        `${what}: không kết nối được tới Google.`,
        { cause },
      );
    }
    const json: unknown = await res.json().catch(() => undefined);
    if (!res.ok) {
      if (res.status === 401) opts.tokens.invalidate();
      const err =
        isRecord(json) && isRecord(json.error) ? json.error : undefined;
      const reason =
        err && typeof err.status === "string" ? err.status : undefined;
      throw errorFromSheetsStatus(res.status, what, reason);
    }
    if (json === undefined) throw bad(what, "không phải JSON");
    return json;
  }

  async function batchGet(ranges: readonly string[]): Promise<RangeValues[]> {
    if (ranges.length === 0) return [];
    const qs = [
      ...ranges.map((r) => `ranges=${encodeURIComponent(r)}`),
      "valueRenderOption=UNFORMATTED_VALUE",
    ].join("&");
    const what = "batchGet";
    const json = await call(what, "GET", `${base}/values:batchGet?${qs}`);
    const vr = isRecord(json) ? json.valueRanges : undefined;
    if (!Array.isArray(vr) || vr.length !== ranges.length) {
      throw bad(what, "thiếu valueRanges");
    }
    return vr.map((item: unknown) => {
      if (!isRecord(item) || typeof item.range !== "string") {
        throw bad(what, "valueRange sai dạng");
      }
      const raw = item.values;
      if (raw === undefined) return { range: item.range, values: [] };
      if (!Array.isArray(raw)) throw bad(what, "values không phải mảng");
      const values = raw.map((row: unknown) => {
        if (!Array.isArray(row) || !row.every(isCell)) {
          throw bad(what, "ô có kiểu không hỗ trợ");
        }
        return [...row] as CellValue[];
      });
      return { range: item.range, values };
    });
  }

  async function batchUpdate(data: readonly RangeUpdate[]): Promise<void> {
    if (data.length === 0) return;
    await call("batchUpdate", "POST", `${base}/values:batchUpdate`, {
      valueInputOption: "RAW",
      data: data.map((d) => ({ range: d.range, values: d.values })),
    });
  }

  async function append(range: string, rows: readonly Row[]): Promise<void> {
    if (rows.length === 0) return;
    const qs = "valueInputOption=RAW&insertDataOption=INSERT_ROWS";
    await call(
      "append",
      "POST",
      `${base}/values/${encodeURIComponent(range)}:append?${qs}`,
      { values: rows },
    );
  }

  async function ensureTabs(
    specs: readonly TabSpec[],
  ): Promise<EnsureTabsResult> {
    const what = "ensureTabs";
    const meta = await call(
      what,
      "GET",
      `${base}?fields=${encodeURIComponent("sheets.properties(sheetId,title)")}`,
    );
    const existing = new Map<string, number>(); // title -> sheetId
    const sheets = isRecord(meta) ? meta.sheets : undefined;
    if (!Array.isArray(sheets)) throw bad(what, "thiếu sheets");
    for (const s of sheets) {
      const p = isRecord(s) ? s.properties : undefined;
      if (
        isRecord(p) &&
        typeof p.title === "string" &&
        typeof p.sheetId === "number"
      ) {
        existing.set(p.title, p.sheetId);
      }
    }

    const present = specs.filter((s) => existing.has(s.title));
    const missing = specs.filter((s) => !existing.has(s.title));
    const emptyHeader: TabSpec[] = [];
    const headerUpgrades: { spec: TabSpec; oldLength: number }[] = [];

    if (present.length > 0) {
      const got = await batchGet(
        present.map((s) => `${quoteTab(s.title)}!1:1`),
      );
      present.forEach((spec, i) => {
        const row = got[i]?.values[0] ?? [];
        if (row.length === 0) {
          emptyHeader.push(spec);
          return;
        }
        const same =
          row.length === spec.header.length &&
          spec.header.every((h, c) => row[c] === h);
        const canAppend =
          spec.title === "jars" &&
          row.length < spec.header.length &&
          row.length > spec.header.indexOf("origin") &&
          row.every((h, c) => h === spec.header[c]);
        if (canAppend) {
          headerUpgrades.push({ spec, oldLength: row.length });
          return;
        }
        if (!same) {
          throw new SheetsError(
            "HEADER_MISMATCH",
            `Tab "${spec.title}" có header khác chuẩn. Mong đợi: [${spec.header.join(", ")}]; thực tế: [${row.join(", ")}]. Không tự sửa.`,
          );
        }
      });
    }

    const requests: unknown[] = missing.map((s) => ({
      addSheet: {
        properties: { title: s.title, gridProperties: { frozenRowCount: 1 } },
      },
    }));
    for (const s of emptyHeader) {
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: existing.get(s.title),
            gridProperties: { frozenRowCount: 1 },
          },
          fields: "gridProperties.frozenRowCount",
        },
      });
    }
    if (requests.length > 0 || headerUpgrades.length > 0) {
      if (requests.length > 0) {
        await call(what, "POST", `${base}:batchUpdate`, { requests });
      }
      await batchUpdate([
        ...[...missing, ...emptyHeader].map((s) => ({
          range: `${quoteTab(s.title)}!A1:${columnLetter(s.header.length)}1`,
          values: [s.header],
        })),
        ...headerUpgrades.map(({ spec, oldLength }) => ({
          range: `${quoteTab(spec.title)}!${columnLetter(oldLength + 1)}1:${columnLetter(spec.header.length)}1`,
          values: [spec.header.slice(oldLength)],
        })),
      ]);
    }
    return {
      created: missing.map((s) => s.title),
      initialized: emptyHeader.map((s) => s.title),
    };
  }

  return { batchGet, batchUpdate, append, ensureTabs };
}
