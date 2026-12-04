import { useSyncExternalStore } from "react";
import { getSyncController } from "./foreground.native";

const noop = () => () => {};

/** Network state for sync UI (A-06 / A-08). `true` when sync is not configured. */
export function useSyncOnline(): boolean {
  const c = getSyncController();
  return useSyncExternalStore(
    c ? (l) => c.subscribe(l) : noop,
    () => c?.getOnline() ?? true,
    () => true,
  );
}
