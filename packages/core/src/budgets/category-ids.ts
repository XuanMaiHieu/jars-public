import type { BudgetRow } from "@jars/db";
import { uuidSchema } from "../domain/schemas";
import type { Budget } from "../domain/types";

/**
 * `budgets.category_ids` as stored (one JSON cell, ADR 18) → ids. Shared by
 * the budget service and sync. Keeps only valid UUID strings, dedupes and
 * sorts (the canonical form); malformed JSON / not an array → `[]`.
 */
export function parseCategoryIds(json: string): string[] {
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const ids = v.filter(
    (x): x is string =>
      typeof x === "string" && uuidSchema.safeParse(x).success,
  );
  return [...new Set(ids)].sort();
}

/** A `budgets` row → the domain `Budget` (category ids parsed). */
export function toBudget(row: BudgetRow): Budget {
  return { ...row, categoryIds: parseCategoryIds(row.categoryIds) };
}
