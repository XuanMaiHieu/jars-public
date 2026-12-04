import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { getNativeContext } from "./native-context.native";

export const BACKGROUND_SYNC_TASK = "jars-background-sync";
/** Android's minimum for periodic background work (minutes). */
const MINIMUM_INTERVAL_MIN = 15;

// Must run at module top level (also in the headless context Android starts
// for the task): imported from the root layout via `register-background`.
TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
  try {
    const { runner } = await getNativeContext();
    if (!runner) return BackgroundTask.BackgroundTaskResult.Success;
    // Automatic run (no `force`): persisted backoff / halt are respected.
    const r = await runner.run();
    return r.ok || r.skipped
      ? BackgroundTask.BackgroundTaskResult.Success
      : BackgroundTask.BackgroundTaskResult.Failed;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Idempotent; failures (restricted background mode, Expo Go…) are not fatal. */
export async function registerBackgroundSync(): Promise<void> {
  try {
    await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK, {
      minimumInterval: MINIMUM_INTERVAL_MIN,
    });
  } catch {
    // foreground triggers still work
  }
}
