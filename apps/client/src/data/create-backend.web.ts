import type { DataService } from "@jars/core";
import { type BackendKind, resolveApiBaseUrl } from "./backend";
import { HttpDataService } from "./http-data-service";

export const BACKEND: BackendKind = "http";

export async function createBackend(): Promise<DataService> {
  return new HttpDataService({
    baseUrl: resolveApiBaseUrl({
      // Literal `process.env.EXPO_PUBLIC_*` so Metro inlines it.
      envUrl: process.env.EXPO_PUBLIC_API_URL,
      dev: __DEV__,
      origin: globalThis.location?.origin,
    }),
  });
}
