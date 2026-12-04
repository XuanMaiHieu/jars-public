/** Trim + Unicode NFC. Applied on write and on pull (architecture §5). */
export function normalizeCategoryName(s: string): string {
  return s.trim().normalize("NFC");
}

/**
 * Key for duplicate comparison (sync-protocol §3): normalized + lowercase.
 * "Cafe" and " cafe" share a key; NFD and NFC "Ăn" share a key.
 */
export function categoryNameKey(s: string): string {
  return normalizeCategoryName(s).toLowerCase();
}
