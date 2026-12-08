import type { AlertItem } from "./alert-types";

export type SnoozeMap = Record<string, string>;

export function isSnoozed(map: SnoozeMap, key: string, today: string): boolean {
  const until = map[key];
  return until !== undefined && until >= today;
}

export function splitVisible(
  items: readonly AlertItem[],
  map: SnoozeMap,
  today: string,
): { visible: AlertItem[]; hidden: AlertItem[] } {
  const visible: AlertItem[] = [];
  const hidden: AlertItem[] = [];
  for (const it of items) {
    (isSnoozed(map, it.key, today) ? hidden : visible).push(it);
  }
  return { visible, hidden };
}

export function snooze(map: SnoozeMap, item: AlertItem): SnoozeMap {
  return { ...map, [item.key]: item.snoozeUntil };
}

export function unsnooze(
  map: SnoozeMap,
  items: readonly AlertItem[],
): SnoozeMap {
  const next = { ...map };
  for (const it of items) delete next[it.key];
  return next;
}

export function pruneSnoozed(map: SnoozeMap, today: string): SnoozeMap {
  const out: SnoozeMap = {};
  for (const [k, until] of Object.entries(map)) {
    if (until >= today) out[k] = until;
  }
  return out;
}
