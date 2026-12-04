import {
  categoryNameKey,
  createServices,
  type JarsDb,
  normalizeCategoryName,
  nowIso,
  parseLegacyDate,
} from "@jars/core";
import { categories, transactions } from "@jars/db";
import { v5 as uuidv5 } from "uuid";
import { type CategoryStyle, loadCategoryStyles } from "./category-style";
import type { RawRow } from "./xlsx-reader";

/** Fixed namespace for every id the importer derives. NEVER change it. */
export const IMPORT_NAMESPACE = "6f1c2b8e-3a47-4d5e-9b0c-7e2a41d8c5f3";

export interface ParsedRow {
  rowNumber: number;
  id: string;
  occurredAt: string;
  categoryName: string;
  categoryKey: string;
  type: "income" | "expense";
  amount: number;
  note: string | null;
}

export interface ImportError {
  /** 1-based spreadsheet row; null for non-row errors (category-level). */
  row: number | null;
  message: string;
}

export interface ImportStats {
  rowsRead: number;
  categoriesCreated: number;
  categoriesSkipped: number;
  transactionsCreated: number;
  transactionsSkipped: number;
  errors: ImportError[];
  /** Over all valid rows of the file, whether or not they were already in the DB. */
  totalIncome: number;
  totalExpense: number;
}

export interface ImportOptions {
  dryRun?: boolean;
  /** Throw on the first error instead of collecting. */
  strict?: boolean;
  /** Single timestamp stamped on every written record. Default: run start. */
  now?: string;
  styles?: Map<string, CategoryStyle>;
}

export function categoryId(name: string): string {
  return uuidv5(`category:${categoryNameKey(name)}`, IMPORT_NAMESPACE);
}

export function transactionId(
  fields: { date: string; category: string; note: string; amount: string },
  occurrenceIndex: number,
): string {
  const key = `${fields.date}|${fields.category}|${fields.note}|${fields.amount}|${occurrenceIndex}`;
  return uuidv5(`tx:${key}`, IMPORT_NAMESPACE);
}

function cellText(v: unknown): string {
  return v === null || v === undefined ? "" : String(v);
}

/**
 * Parse + validate raw rows. Pure: no DB. Rows that fail go to `errors` (or
 * throw when `strict`). The occurrence index counts rows whose four raw fields
 * are all equal, in file order, including rows that later fail validation.
 */
export function parseRows(
  rows: RawRow[],
  styles: Map<string, CategoryStyle>,
  strict = false,
): { parsed: ParsedRow[]; errors: ImportError[] } {
  const parsed: ParsedRow[] = [];
  const errors: ImportError[] = [];
  const seen = new Map<string, number>();
  const fail = (row: number, message: string) => {
    if (strict) throw new Error(`Row ${row}: ${message}`);
    errors.push({ row, message });
  };

  for (const r of rows) {
    const raw = {
      date: cellText(r.date),
      category: cellText(r.category),
      note: cellText(r.note),
      amount: cellText(r.amount),
    };
    const dupKey = `${raw.date}|${raw.category}|${raw.note}|${raw.amount}`;
    const occurrence = seen.get(dupKey) ?? 0;
    seen.set(dupKey, occurrence + 1);

    let occurredAt: string;
    try {
      occurredAt = parseLegacyDate(raw.date);
    } catch (e) {
      fail(r.rowNumber, `bad date: ${(e as Error).message}`);
      continue;
    }
    if (!/^-?\d+$/.test(raw.amount.trim())) {
      fail(r.rowNumber, `bad amount "${raw.amount}"`);
      continue;
    }
    const signed = Number(raw.amount.trim());
    if (!Number.isSafeInteger(signed) || signed === 0) {
      fail(
        r.rowNumber,
        `amount must be a non-zero safe integer: "${raw.amount}"`,
      );
      continue;
    }
    const name = normalizeCategoryName(raw.category);
    if (name === "") {
      fail(r.rowNumber, "empty category");
      continue;
    }
    const style = styles.get(name);
    if (!style) {
      fail(
        r.rowNumber,
        `category "${name}" is missing from category-style.json`,
      );
      continue;
    }
    const type = signed < 0 ? "expense" : "income";
    if (style.type !== type) {
      fail(
        r.rowNumber,
        `category "${name}" is ${style.type} in style file but amount sign says ${type}`,
      );
      continue;
    }
    const note = raw.note.trim();
    if (note.length > 500) {
      fail(r.rowNumber, "note longer than 500 chars");
      continue;
    }
    parsed.push({
      rowNumber: r.rowNumber,
      id: transactionId(raw, occurrence),
      occurredAt,
      categoryName: name,
      categoryKey: categoryNameKey(name),
      type,
      amount: Math.abs(signed),
      note: note === "" ? null : note,
    });
  }
  return { parsed, errors };
}

/** Plan + (unless dry-run) write. Idempotent; never touches existing ids. */
export function importRows(
  db: JarsDb,
  rows: RawRow[],
  opts: ImportOptions = {},
): ImportStats {
  const styles = opts.styles ?? loadCategoryStyles();
  const now = opts.now ?? nowIso();
  const strict = opts.strict ?? false;

  const { parsed, errors } = parseRows(rows, styles, strict);
  const stats: ImportStats = {
    rowsRead: rows.length,
    categoriesCreated: 0,
    categoriesSkipped: 0,
    transactionsCreated: 0,
    transactionsSkipped: 0,
    errors,
    totalIncome: 0,
    totalExpense: 0,
  };
  for (const p of parsed) {
    if (p.type === "income") stats.totalIncome += p.amount;
    else stats.totalExpense += p.amount;
  }

  // Existence must include soft-deleted rows; core's get/list hide them.
  const existingCategories = db.select().from(categories).all();
  const existingCategoryIds = new Set(existingCategories.map((c) => c.id));
  const deletedCategoryIds = new Set(
    existingCategories.filter((c) => c.deletedAt !== null).map((c) => c.id),
  );
  const liveNameKeys = new Map<string, string>();
  for (const c of existingCategories) {
    if (c.deletedAt === null) liveNameKeys.set(categoryNameKey(c.name), c.id);
  }
  const existingTxIds = new Set(
    db
      .select({ id: transactions.id })
      .from(transactions)
      .all()
      .map((t) => t.id),
  );

  const needed = new Map<string, CategoryStyle>();
  for (const p of parsed) {
    const style = styles.get(p.categoryName);
    if (style) needed.set(p.categoryKey, style);
  }

  let nextId = "";
  const svc = createServices(db, {
    origin: "import",
    now: () => now,
    newId: () => nextId,
  });

  const blocked = new Set<string>();
  const block = (key: string, message: string) => {
    if (strict) throw new Error(message);
    errors.push({ row: null, message });
    blocked.add(key);
  };
  for (const [key, style] of needed) {
    const id = categoryId(style.name);
    if (existingCategoryIds.has(id)) {
      if (deletedCategoryIds.has(id)) {
        block(
          key,
          `category "${style.name}" was soft-deleted; not resurrecting, its transactions are skipped`,
        );
      } else {
        stats.categoriesSkipped++;
      }
      continue;
    }
    const clash = liveNameKeys.get(key);
    if (clash !== undefined) {
      block(
        key,
        `category "${style.name}" already exists with a different id (${clash}); its transactions are skipped`,
      );
      continue;
    }
    if (!opts.dryRun) {
      nextId = id;
      svc.categories.create({
        name: style.name,
        type: style.type,
        icon: style.icon,
        color: style.color,
        sortOrder: style.sortOrder,
      });
    }
    stats.categoriesCreated++;
  }

  for (const p of parsed) {
    if (blocked.has(p.categoryKey)) continue;
    if (existingTxIds.has(p.id)) {
      stats.transactionsSkipped++;
      continue;
    }
    if (!opts.dryRun) {
      nextId = p.id;
      svc.transactions.create({
        occurredAt: p.occurredAt,
        categoryId: categoryId(p.categoryName),
        amount: p.amount,
        note: p.note,
      });
    }
    stats.transactionsCreated++;
  }
  return stats;
}
