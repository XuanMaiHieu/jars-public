import { isValidOrigin } from "@jars/core";
import type { RecordOrigin } from "@jars/db";

export const IMPORT_ORIGIN: RecordOrigin = "import";

export function canRunImportForOrigin(origin: string): boolean {
  return isValidOrigin(origin) && origin === IMPORT_ORIGIN;
}
