import { v5 as uuidv5 } from "uuid";

/** UUIDv5 namespace of `budget_amounts` ids (ADR 18). Never change it. */
export const BUDGET_AMOUNT_NAMESPACE = "298c5461-1557-460d-97d6-f09b3665de31";

/**
 * Deterministic id of the limit row of `budgetId` effective from
 * `effectiveFrom` (`YYYY-MM-DD`): two devices setting the same period write
 * the same id, so LWW keeps one row (ADR 18). Every write path must use it.
 */
export function budgetAmountId(
  budgetId: string,
  effectiveFrom: string,
): string {
  return uuidv5(
    `budget-amount:${budgetId}:${effectiveFrom}`,
    BUDGET_AMOUNT_NAMESPACE,
  );
}

/** UUIDv5 namespace of the deterministic jar ids (ADR 20). Never change it. */
export const JAR_NAMESPACE = "45f816cf-bcbf-4b97-9e63-798cc109b7dc";

/**
 * Id of the `jar_categories` row of `categoryId`: one row per category, so
 * two devices assigning it collide on id and LWW keeps one (ADR 20).
 */
export function jarCategoryId(categoryId: string): string {
  return uuidv5(`jar-cat:${categoryId}`, JAR_NAMESPACE);
}

/** Id of the `jar_overrides` row of `transactionId` (one per transaction, ADR 20). */
export function jarOverrideId(transactionId: string): string {
  return uuidv5(`jar-ovr:${transactionId}`, JAR_NAMESPACE);
}

/**
 * Id of the `allocate` entry putting part of income `sourceTxId` into
 * `jarId`: two devices splitting the same income write the same ids, so it
 * is never counted twice (PRD-04 v2 §8 #9). Hence one line per jar per split.
 */
export function jarAllocationEntryId(
  sourceTxId: string,
  jarId: string,
): string {
  return uuidv5(`jar-alloc:${sourceTxId}:${jarId}`, JAR_NAMESPACE);
}

/**
 * Id of the `paid` mark of `transactionId` (ADR 24): one transaction counts
 * for one bill, so two devices marking it collide on id and LWW keeps one.
 */
export function jarBillPaidMarkId(transactionId: string): string {
  return uuidv5(`bill-paid:${transactionId}`, JAR_NAMESPACE);
}

/** Id of the `skip` mark of (`billId`, `month` `YYYY-MM`) (ADR 24). */
export function jarBillSkipMarkId(billId: string, month: string): string {
  return uuidv5(`bill-skip:${billId}:${month}`, JAR_NAMESPACE);
}

/**
 * Id of the skip of goal `jarId`'s cycle (`cycleStart` anchor,
 * `cycleDeadline`), both `YYYY-MM-DD` (ADR 25): two devices skipping the
 * same cycle collide on id and LWW keeps one.
 */
export function goalCycleSkipMarkId(
  jarId: string,
  cycleStart: string,
  cycleDeadline: string,
): string {
  return uuidv5(
    `goal-skip:${jarId}:${cycleStart}:${cycleDeadline}`,
    JAR_NAMESPACE,
  );
}

/** UUIDv5 namespace of the deterministic investment ids (ADR 21). Never change it. */
export const INVESTMENT_NAMESPACE = "51b939b0-4e26-4ef0-a6c5-8a9eae9f04b8";

/**
 * Id of the `asset_prices` row of (`provider`, `product`, `date`
 * `YYYY-MM-DD` Vietnam time): one row per shop + product + day, so two
 * devices writing the same day collide on id and LWW keeps one (ADR 21).
 */
export function assetPriceId(
  provider: string,
  product: string,
  date: string,
): string {
  return uuidv5(`price:${provider}:${product}:${date}`, INVESTMENT_NAMESPACE);
}
