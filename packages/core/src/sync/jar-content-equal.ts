import { serializeIncomeRuleLines } from "../domain/schemas";
import type {
  IncomeRule,
  Jar,
  JarCategory,
  JarEntry,
  JarOverride,
} from "../domain/types";
import { sameInstant } from "./instant";

export type JarRecord = Jar;
export type JarCategoryRecord = JarCategory;
export type JarEntryRecord = JarEntry;
export type IncomeRuleRecord = IncomeRule;
export type JarOverrideRecord = JarOverride;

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
    (a.monthlyLimit ?? null) === (b.monthlyLimit ?? null) &&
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
