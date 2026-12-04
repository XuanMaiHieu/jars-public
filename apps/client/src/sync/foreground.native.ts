import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { AppState } from "react-native";
import { registerBackgroundSync } from "./background-task.native";
import { createSyncController, type SyncController } from "./controller";
import { getNativeContext } from "./native-context.native";
import { emitSyncCycle } from "./sync-events";

/** `isInternetReachable` is null while unknown: only an explicit `false` means offline. */
export function isOnline(
  s: Pick<NetInfoState, "isConnected" | "isInternetReachable">,
): boolean {
  return s.isConnected !== false && s.isInternetReachable !== false;
}

let controller: SyncController | null = null;

/** Controller of this JS context; `null` when sync is not configured (no key embedded). */
export function getSyncController(): SyncController | null {
  return controller;
}

/**
 * Wires the foreground triggers once (start, AppState, NetInfo, 60 s timer,
 * background task registration). Returns the controller, or null when this
 * build has no embedded sync config.
 */
export async function startForegroundSync(): Promise<SyncController | null> {
  if (controller) return controller;
  const { runner } = await getNativeContext();
  if (!runner) return null;
  const c = createSyncController({
    run: () => runner.run(),
    onResult: emitSyncCycle,
  });
  controller = c;

  const net = await NetInfo.fetch();
  c.start({
    online: isOnline(net),
    foreground: AppState.currentState === "active",
  });
  NetInfo.addEventListener((s) => c.setOnline(isOnline(s)));
  AppState.addEventListener("change", (s) => c.setForeground(s === "active"));
  void registerBackgroundSync();
  return c;
}
