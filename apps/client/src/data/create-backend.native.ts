import type { DataService } from "@jars/core";
import { startForegroundSync } from "../sync/foreground.native";
import { getNativeContext } from "../sync/native-context.native";
import { SyncAwareDataService } from "../sync/sync-aware-data-service";
import type { BackendKind } from "./backend";

export const BACKEND: BackendKind = "local";

/**
 * Opens jars.db (migrations applied), builds the sync runner when this APK
 * embeds the sync config (S-05), starts the foreground triggers and returns
 * the service. One DB + one runner per JS context (`getNativeContext`).
 */
export async function createBackend(): Promise<DataService> {
  const { db, runner } = await getNativeContext();
  const controller = await startForegroundSync();
  return new SyncAwareDataService(
    db,
    { origin: "android", ...(runner ? { syncRunner: runner } : {}) },
    {
      onWrite: () => controller?.notifyWrite(),
      getOnline: () => controller?.getOnline() ?? true,
    },
  );
}
