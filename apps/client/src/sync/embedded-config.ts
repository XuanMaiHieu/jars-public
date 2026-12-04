/** `extra.sync` as injected by `app.config.ts` when `JARS_EMBED_SYNC=1` (APK builds only). */
export interface EmbeddedSync {
  sheetId: string;
  clientEmail: string;
  privateKey: string;
}

/** Validates the untyped `Constants.expoConfig.extra`; `null` = sync not configured. */
export function parseEmbeddedSync(extra: unknown): EmbeddedSync | null {
  if (typeof extra !== "object" || extra === null) return null;
  const sync = (extra as Record<string, unknown>).sync;
  if (typeof sync !== "object" || sync === null) return null;
  const { sheetId, clientEmail, privateKey } = sync as Record<string, unknown>;
  if (
    typeof sheetId !== "string" ||
    typeof clientEmail !== "string" ||
    typeof privateKey !== "string" ||
    sheetId === "" ||
    clientEmail === "" ||
    privateKey === ""
  ) {
    return null;
  }
  return { sheetId, clientEmail, privateKey };
}
