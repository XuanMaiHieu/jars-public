// Types for the platform-specific modules `create-backend.web.ts` (HTTP) and
// `create-backend.native.ts` (expo-sqlite). Metro picks one by extension, so
// the other platform's dependencies never reach its bundle.
import type { DataService } from "@jars/core";
import type { BackendKind } from "./backend";

export const BACKEND: BackendKind;
export function createBackend(): Promise<DataService>;
