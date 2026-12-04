/**
 * Codecs + content equality of the five jar tabs (ADR 20, PRD-04 v2 §7):
 * `jars`, `jar_categories`, `jar_entries`, `income_rules`, `jar_overrides`.
 * Plain LWW tables (`lww-tables.ts` holds the shared description).
 *
 * A row = a few display columns on the left (jar / category names, labels;
 * written, never read) + the machine columns in `*_SYNC_COLUMNS` order.
 * Any machine cell that does not decode (bad enum, non-integer amount, a
 * JSON cell that fails the contract's zod, an id that is not the
 * deterministic one) → `malformed` (reported as `MALFORMED_REMOTE_ROW`,
 * never blocks the cycle).
 *
 * Deterministic ids are checked on read: `jar_categories.id =
 * jarCategoryId(category_id)`, `jar_overrides.id =
 * jarOverrideId(transaction_id)` and, for `allocate` entries, `id =
 * jarAllocationEntryId(source_tx_id, jar_id)`. The first two tables have a
 * UNIQUE index on that column, so a row whose id does not match it could
 * make the local apply fail (a second row for the same category); with the
 * check, two rows for the same category / income split always share the id
 * and LWW keeps one (never counted twice).
 */
import {
  INCOME_RULE_SYNC_COLUMNS,
  type IncomeRuleSyncColumn,
  JAR_CATEGORY_SYNC_COLUMNS,
  JAR_ENTRY_KINDS,
  JAR_ENTRY_SYNC_COLUMNS,
  JAR_KINDS,
  JAR_OVERRIDE_SYNC_COLUMNS,
  JAR_STATUSES,
  JAR_SYNC_COLUMNS,
  type JarCategorySyncColumn,
  type JarEntryKind,
  type JarEntrySyncColumn,
  type JarKind,
  type JarOverrideSyncColumn,
  type JarSyncColumn,
} from "@jars/db";
import {
  jarAllocationEntryId,
  jarCategoryId,
  jarOverrideId,
} from "../domain/ids";
import {
  BPS_MAX,
  categoryColorSchema,
  categoryIconSchema,
  incomeRuleInputSchema,
  incomeRuleLinesJsonSchema,
  jarNameSchema,
  jarShapeIssues,
  RENEW_MONTHS_MAX,
  serializeIncomeRuleLines,
} from "../domain/schemas";
import type {
  IncomeRule,
  Jar,
  JarCategory,
  JarEntry,
  JarOverride,
} from "../domain/types";
import {
  INCOME_RULE_DISPLAY_COLUMNS,
  JAR_CATEGORY_DISPLAY_COLUMNS,
  JAR_DISPLAY_COLUMNS,
  JAR_ENTRY_DISPLAY_COLUMNS,
  JAR_OVERRIDE_DISPLAY_COLUMNS,
} from "../sheets/specs";
import {
  cell,
  type DecodeResult,
  isBlank,
  Reader,
  type SheetCell,
} from "./codec-cells";
import { sameInstant } from "./instant";

export type JarRecord = Jar;
export type JarCategoryRecord = JarCategory;
export type JarEntryRecord = JarEntry;
export type IncomeRuleRecord = IncomeRule;
export type JarOverrideRecord = JarOverride;

/** What the jar display columns look up (final state of the cycle). */
export interface JarDisplayLookup {
  categoryName(id: string): string | undefined;
  jarName(id: string): string | undefined;
}

const NO_LOOKUP: JarDisplayLookup = {
  categoryName: () => undefined,
  jarName: () => undefined,
};

const JAR_KIND_LABEL: Record<JarKind, string> = {
  spend: "Chi tiêu",
  saving: "Tích luỹ",
  goal: "Mục tiêu",
};
const ENTRY_KIND_LABEL: Record<JarEntryKind, string> = {
  allocate: "Chia thu nhập",
  seed: "Nạp ban đầu",
  transfer: "Chuyển",
  release: "Trả về Chưa chia",
};

/** "Mặc định" (no category) | category names in id order (unknown left out). */
export function incomeRuleCategoriesLabel(
  r: IncomeRuleRecord,
  lookup: JarDisplayLookup,
): string {
  if (r.categoryIds.length === 0) return "Mặc định";
  return r.categoryIds
    .map((id) => lookup.categoryName(id))
    .filter((n): n is string => n !== undefined)
    .join(", ");
}

// ---------------------------------------------------------------------------
// content equality (timestamps compared as instants)

const sameIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

export function jarContentEqual(a: JarRecord, b: JarRecord): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.icon === b.icon &&
    a.color === b.color &&
    a.kind === b.kind &&
    a.parentId === b.parentId &&
    a.startDate === b.startDate &&
    a.target === b.target &&
    a.deadline === b.deadline &&
    a.feedBps === b.feedBps &&
    a.feedMonthly === b.feedMonthly &&
    (a.renewMonths ?? null) === (b.renewMonths ?? null) &&
    (a.cycleStart ?? null) === (b.cycleStart ?? null) &&
    a.status === b.status &&
    a.sortOrder === b.sortOrder &&
    a.origin === b.origin &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function jarCategoryContentEqual(
  a: JarCategoryRecord,
  b: JarCategoryRecord,
): boolean {
  return (
    a.id === b.id &&
    a.categoryId === b.categoryId &&
    a.jarId === b.jarId &&
    a.origin === b.origin &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function jarEntryContentEqual(
  a: JarEntryRecord,
  b: JarEntryRecord,
): boolean {
  return (
    a.id === b.id &&
    a.jarId === b.jarId &&
    a.kind === b.kind &&
    a.amount === b.amount &&
    a.sourceTxId === b.sourceTxId &&
    a.transferGroup === b.transferGroup &&
    a.note === b.note &&
    a.origin === b.origin &&
    sameInstant(a.occurredAt, b.occurredAt) &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function incomeRuleContentEqual(
  a: IncomeRuleRecord,
  b: IncomeRuleRecord,
): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    sameIds(a.categoryIds, b.categoryIds) &&
    serializeIncomeRuleLines(a.lines) === serializeIncomeRuleLines(b.lines) &&
    a.autoApply === b.autoApply &&
    a.sortOrder === b.sortOrder &&
    a.origin === b.origin &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

export function jarOverrideContentEqual(
  a: JarOverrideRecord,
  b: JarOverrideRecord,
): boolean {
  return (
    a.id === b.id &&
    a.transactionId === b.transactionId &&
    a.jarId === b.jarId &&
    a.origin === b.origin &&
    sameInstant(a.updatedAt, b.updatedAt) &&
    sameInstant(a.deletedAt, b.deletedAt)
  );
}

// ---------------------------------------------------------------------------
// encode

export function encodeJarRow(
  j: JarRecord,
  lookup: JarDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<JarSyncColumn, string | number | null> = {
    id: j.id,
    name: j.name,
    icon: j.icon,
    color: j.color,
    kind: j.kind,
    parent_id: j.parentId,
    start_date: j.startDate,
    target: j.target,
    deadline: j.deadline,
    feed_bps: j.feedBps,
    feed_monthly: j.feedMonthly ?? null,
    renew_months: j.renewMonths ?? null,
    cycle_start: j.cycleStart ?? null,
    status: j.status,
    sort_order: j.sortOrder,
    updated_at: j.updatedAt,
    deleted_at: j.deletedAt,
    origin: j.origin,
  };
  return [
    j.name,
    JAR_KIND_LABEL[j.kind],
    j.parentId === null ? "" : (lookup.jarName(j.parentId) ?? ""),
    ...JAR_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeJarCategoryRow(
  c: JarCategoryRecord,
  lookup: JarDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<JarCategorySyncColumn, string | number | null> = {
    id: c.id,
    category_id: c.categoryId,
    jar_id: c.jarId,
    updated_at: c.updatedAt,
    deleted_at: c.deletedAt,
    origin: c.origin,
  };
  return [
    lookup.categoryName(c.categoryId) ?? "",
    lookup.jarName(c.jarId) ?? "",
    ...JAR_CATEGORY_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeJarEntryRow(
  e: JarEntryRecord,
  lookup: JarDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<JarEntrySyncColumn, string | number | null> = {
    id: e.id,
    jar_id: e.jarId,
    kind: e.kind,
    amount: e.amount,
    occurred_at: e.occurredAt,
    source_tx_id: e.sourceTxId,
    transfer_group: e.transferGroup,
    note: e.note,
    updated_at: e.updatedAt,
    deleted_at: e.deletedAt,
    origin: e.origin,
  };
  return [
    lookup.jarName(e.jarId) ?? "",
    ENTRY_KIND_LABEL[e.kind],
    e.amount,
    ...JAR_ENTRY_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeIncomeRuleRow(
  r: IncomeRuleRecord,
  lookup: JarDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<IncomeRuleSyncColumn, string | number | null> = {
    id: r.id,
    name: r.name,
    category_ids: JSON.stringify(r.categoryIds),
    lines: serializeIncomeRuleLines(r.lines),
    auto_apply: r.autoApply ? 1 : 0,
    sort_order: r.sortOrder,
    updated_at: r.updatedAt,
    deleted_at: r.deletedAt,
    origin: r.origin,
  };
  return [
    r.name,
    incomeRuleCategoriesLabel(r, lookup),
    ...INCOME_RULE_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

export function encodeJarOverrideRow(
  o: JarOverrideRecord,
  lookup: JarDisplayLookup = NO_LOOKUP,
): SheetCell[] {
  const values: Record<JarOverrideSyncColumn, string | number | null> = {
    id: o.id,
    transaction_id: o.transactionId,
    jar_id: o.jarId,
    updated_at: o.updatedAt,
    deleted_at: o.deletedAt,
    origin: o.origin,
  };
  return [
    lookup.jarName(o.jarId) ?? "",
    ...JAR_OVERRIDE_SYNC_COLUMNS.map((col) => cell(values[col])),
  ];
}

// ---------------------------------------------------------------------------
// decode

/** Blank row, or a row with only display cells (hand-typed) → malformed. */
export function preCheck(
  cells: readonly unknown[],
  offset: number,
): DecodeResult<never> | null {
  if (isBlank(cells)) return { kind: "blank" };
  if (isBlank(cells.slice(offset))) {
    return {
      kind: "malformed",
      id: null,
      error: "machine columns empty (hand-entered row is not synced)",
    };
  }
  return null;
}

const JAR_OFFSET = JAR_DISPLAY_COLUMNS.length;
const JAR_CATEGORY_OFFSET = JAR_CATEGORY_DISPLAY_COLUMNS.length;
const JAR_ENTRY_OFFSET = JAR_ENTRY_DISPLAY_COLUMNS.length;
const INCOME_RULE_OFFSET = INCOME_RULE_DISPLAY_COLUMNS.length;
const JAR_OVERRIDE_OFFSET = JAR_OVERRIDE_DISPLAY_COLUMNS.length;

function checkIcon<C extends string>(r: Reader<C>, col: C): string | null {
  const v = r.text(col);
  if (v !== null && !categoryIconSchema.safeParse(v).success) {
    r.errors.push(`${col}: invalid "${v}"`);
  }
  return v;
}
function checkColor<C extends string>(r: Reader<C>, col: C): string | null {
  const v = r.text(col);
  if (v !== null && !categoryColorSchema.safeParse(v).success) {
    r.errors.push(`${col}: invalid "${v}"`);
  }
  return v;
}

export function decodeJarRow(
  cells: readonly unknown[],
): DecodeResult<JarRecord> {
  const pre = preCheck(cells, JAR_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, JAR_SYNC_COLUMNS, JAR_OFFSET);
  const id = r.uuid("id");
  const nameRaw = r.required("name");
  const name = jarNameSchema.safeParse(nameRaw);
  if (nameRaw !== "" && !name.success)
    r.errors.push(`name: invalid "${nameRaw}"`);
  const icon = checkIcon(r, "icon");
  const color = checkColor(r, "color");
  const kind = r.oneOf("kind", JAR_KINDS);
  const parentId = r.optionalUuid("parent_id");
  const startDate = r.date("start_date");
  const target = r.optionalInteger("target");
  if (target !== null && target <= 0)
    r.errors.push(`target: must be > 0 (got ${target})`);
  const deadline = r.optionalDate("deadline");
  const feedBps = r.optionalInteger("feed_bps");
  if (feedBps !== null && (feedBps < 0 || feedBps > BPS_MAX))
    r.errors.push(`feed_bps: must be 0–${BPS_MAX} (got ${feedBps})`);
  const feedMonthly = r.optionalInteger("feed_monthly");
  if (feedMonthly !== null && feedMonthly <= 0)
    r.errors.push(`feed_monthly: must be > 0 (got ${feedMonthly})`);
  const renewMonths = r.optionalInteger("renew_months");
  if (
    renewMonths !== null &&
    (renewMonths < 1 || renewMonths > RENEW_MONTHS_MAX)
  )
    r.errors.push(
      `renew_months: must be 1–${RENEW_MONTHS_MAX} (got ${renewMonths})`,
    );
  const cycleStart = r.optionalDate("cycle_start");
  const status = r.oneOf("status", JAR_STATUSES);
  const sortOrder = r.integer("sort_order", 0) ?? 0;
  if (sortOrder < 0) r.errors.push("sort_order: negative");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  if (r.errors.length === 0) {
    for (const issue of jarShapeIssues({
      kind,
      parentId,
      startDate,
      target,
      deadline,
      feedBps,
      feedMonthly,
      renewMonths,
      cycleStart,
    })) {
      r.errors.push(`shape: ${issue}`);
    }
  }
  const bad = r.malformed("id");
  if (bad !== null || !name.success) {
    return bad ?? { kind: "malformed", id, error: "invalid row" };
  }
  return {
    kind: "ok",
    record: {
      id,
      name: name.data,
      icon,
      color,
      kind,
      parentId,
      startDate,
      target,
      deadline,
      feedBps,
      feedMonthly,
      renewMonths,
      cycleStart,
      status,
      sortOrder,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeJarCategoryRow(
  cells: readonly unknown[],
): DecodeResult<JarCategoryRecord> {
  const pre = preCheck(cells, JAR_CATEGORY_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, JAR_CATEGORY_SYNC_COLUMNS, JAR_CATEGORY_OFFSET);
  const id = r.uuid("id");
  const categoryId = r.uuid("category_id");
  const jarId = r.uuid("jar_id");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  if (r.errors.length === 0 && id !== jarCategoryId(categoryId)) {
    r.errors.push("id: not jarCategoryId(category_id)");
  }
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: { id, categoryId, jarId, updatedAt, deletedAt, origin },
  };
}

export function decodeJarEntryRow(
  cells: readonly unknown[],
): DecodeResult<JarEntryRecord> {
  const pre = preCheck(cells, JAR_ENTRY_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, JAR_ENTRY_SYNC_COLUMNS, JAR_ENTRY_OFFSET);
  const id = r.uuid("id");
  const jarId = r.uuid("jar_id");
  const kind = r.oneOf("kind", JAR_ENTRY_KINDS);
  const amount = r.nonZeroAmount("amount");
  // Local queries compare occurred_at as +07:00 strings (like transactions).
  const occurredAt = r.vnInstant("occurred_at");
  const sourceTxId = r.optionalUuid("source_tx_id");
  const transferGroup = r.optionalUuid("transfer_group");
  const note = r.note("note");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  if (kind === "allocate" && sourceTxId === null)
    r.errors.push("source_tx_id: required for allocate");
  if (kind === "transfer" && transferGroup === null)
    r.errors.push("transfer_group: required for transfer");
  // sign by kind: money in (allocate / seed) > 0, back to Chưa chia < 0,
  // transfer either way (≠ 0 is checked by nonZeroAmount)
  if ((kind === "allocate" || kind === "seed") && amount < 0)
    r.errors.push(`amount: must be > 0 for ${kind} (got ${amount})`);
  if (kind === "release" && amount > 0)
    r.errors.push(`amount: must be < 0 for release (got ${amount})`);
  if (
    r.errors.length === 0 &&
    kind === "allocate" &&
    sourceTxId !== null &&
    id !== jarAllocationEntryId(sourceTxId, jarId)
  ) {
    r.errors.push("id: not jarAllocationEntryId(source_tx_id, jar_id)");
  }
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: {
      id,
      jarId,
      kind,
      amount,
      occurredAt,
      sourceTxId,
      transferGroup,
      note,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

const incomeRuleNameSchema = incomeRuleInputSchema.shape.name;
const incomeRuleCategoryIdsSchema = incomeRuleInputSchema.shape.categoryIds;

export function decodeIncomeRuleRow(
  cells: readonly unknown[],
): DecodeResult<IncomeRuleRecord> {
  const pre = preCheck(cells, INCOME_RULE_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, INCOME_RULE_SYNC_COLUMNS, INCOME_RULE_OFFSET);
  const id = r.uuid("id");
  const nameRaw = r.required("name");
  const name = incomeRuleNameSchema.safeParse(nameRaw);
  if (nameRaw !== "" && !name.success)
    r.errors.push(`name: invalid "${nameRaw}"`);
  const idsRaw = r.required("category_ids");
  let categoryIds: string[] = [];
  if (idsRaw !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(idsRaw);
    } catch {
      parsed = null;
    }
    const ids = incomeRuleCategoryIdsSchema.safeParse(parsed);
    if (ids.success) categoryIds = ids.data;
    else r.errors.push(`category_ids: not a JSON array of UUIDs "${idsRaw}"`);
  }
  const linesRaw = r.required("lines");
  let lines: IncomeRuleRecord["lines"] = [];
  if (linesRaw !== "") {
    const parsed = incomeRuleLinesJsonSchema.safeParse(linesRaw);
    if (parsed.success) lines = parsed.data;
    else {
      const why = parsed.error.issues[0]?.message ?? "invalid";
      r.errors.push(`lines: ${why} "${linesRaw}"`);
    }
  }
  const autoApply = r.integer("auto_apply", null);
  if (autoApply !== null && autoApply !== 0 && autoApply !== 1)
    r.errors.push(`auto_apply: must be 0 or 1 (got ${autoApply})`);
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
      name: name.data,
      categoryIds,
      lines,
      autoApply: autoApply === 1,
      sortOrder,
      updatedAt,
      deletedAt,
      origin,
    },
  };
}

export function decodeJarOverrideRow(
  cells: readonly unknown[],
): DecodeResult<JarOverrideRecord> {
  const pre = preCheck(cells, JAR_OVERRIDE_OFFSET);
  if (pre !== null) return pre;
  const r = new Reader(cells, JAR_OVERRIDE_SYNC_COLUMNS, JAR_OVERRIDE_OFFSET);
  const id = r.uuid("id");
  const transactionId = r.uuid("transaction_id");
  const jarId = r.uuid("jar_id");
  const updatedAt = r.instant("updated_at");
  const deletedAt = r.optionalInstant("deleted_at");
  const origin = r.origin("origin");
  if (r.errors.length === 0 && id !== jarOverrideId(transactionId)) {
    r.errors.push("id: not jarOverrideId(transaction_id)");
  }
  const bad = r.malformed("id");
  if (bad !== null) return bad;
  return {
    kind: "ok",
    record: { id, transactionId, jarId, updatedAt, deletedAt, origin },
  };
}
