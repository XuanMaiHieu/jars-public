import type { DataService } from "@jars/core";
import { Platform } from "react-native";
import { backendFor } from "./backend";
import { BACKEND, createBackend } from "./create-backend";

let instance: Promise<DataService> | null = null;

/**
 * The app's single `DataService`: HTTP on web, local SQLite (after migrations)
 * elsewhere. Resolved once; a failed start is not cached so it can be retried.
 */
export function getDataService(): Promise<DataService> {
  if (!instance) {
    // The platform file extension picks the module; this guards against drift.
    if (backendFor(Platform.OS) !== BACKEND) {
      return Promise.reject(
        new Error(`Backend ${BACKEND} loaded on ${Platform.OS}`),
      );
    }
    instance = createBackend().catch((e: unknown) => {
      instance = null;
      throw e;
    });
  }
  return instance;
}
