import { useSyncExternalStore } from "react";
import { storage } from "../../lib/storage";
import { parseSnoozeMap, pruneSnoozed, type SnoozeMap } from "./alerts-logic";

/** Chỉ lưu trên thiết bị này, không đồng bộ (PRD-04 bổ sung 18/11). */
export const SNOOZE_STORAGE_KEY = "jars.alerts.snoozed";

let current: SnoozeMap = {};
let started = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function load(today: string) {
  if (started) return;
  started = true;
  void storage.getItem(SNOOZE_STORAGE_KEY).then((raw) => {
    // Gộp với thay đổi xảy ra trong lúc đang đọc.
    current = pruneSnoozed({ ...parseSnoozeMap(raw), ...current }, today);
    emit();
  });
}

/** Cập nhật rồi lưu; mọi màn đang nghe (chuông, màn Cảnh báo) đổi theo. */
export function updateSnooze(fn: (m: SnoozeMap) => SnoozeMap) {
  current = fn(current);
  emit();
  void storage.setItem(SNOOZE_STORAGE_KEY, JSON.stringify(current));
}

/** Map các mục đã ẩn (khoá → ngày hết ẩn). */
export function useSnoozeMap(today: string): SnoozeMap {
  load(today);
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => current,
    () => current,
  );
}
