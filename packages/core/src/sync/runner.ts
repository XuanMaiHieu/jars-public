/**
 * The sync runner (task S-04, sync-protocol §3): one full-reconcile cycle
 * with process lock, tab/header check, sheet pushes, atomic local apply,
 * `sync_log`, backoff and `meta`.
 *
 * ## Cycle
 * `ensureTabs` (once per runner; again after HEADER_MISMATCH / BAD_RESPONSE)
 * → 1 `batchGet` (the ten data tabs) → header check → decode → read ALL
 * local rows → `reconcile` → SHEET writes (1 `batchUpdate`: updates + blanked
 * stale duplicates, categories' rows first; then one
 * `append` per data tab: categories, transactions, then the plain LWW tabs
 * in `LWW_TABLE_KEYS` order) → LOCAL writes (one `runTx`,
 * `orderedLocalWrites` order, two-phase names, + `meta`) → `sync_log` append
 * if pulled + pushed > 0 or on error (sync-protocol §2). Conflicts alone
 * never add a log row (a persistent malformed row would log every cycle);
 * they are exposed by `status().conflicts` instead.
 * Requests per cycle: 1 read + ≤ 12 writes (empty appends send nothing;
 * + ensureTabs on a runner's first cycle: 1–2 reads, 0–2 writes).
 *
 * ## Ordering: sheet first, local last (why any single failure is safe)
 * Every value the cycle writes on either side is the plan's FINAL record
 * for that id (LWW winner or a merge fixup), never something in between.
 * - A failure before or during the sheet writes (any call, partial
 *   `batchUpdate`, response lost after Google applied it) leaves local
 *   untouched. The sheet then holds, for some ids, the final record: either
 *   the local record itself (next cycle: equal → nothing to do, no
 *   duplicate because the id is now ON the sheet and is matched, not
 *   appended again) or a pulled/fixup record whose `updated_at` is newer
 *   than local (next cycle: pulled). Not-yet-written ids are simply planned
 *   again.
 * - The local apply is one SQLite transaction: all or nothing. If it fails,
 *   the sheet already has the final records and the next cycle pulls them.
 * - `sync_log` / `meta` failures after the local commit never undo data.
 * - A local edit made while the sheet requests are in flight is protected
 *   by compare-and-set (`applyLocalWrites`): its row is not overwritten, and
 *   its newer `updated_at` is pushed next cycle.
 * Local-first would also converge, but it would expose pulled data that the
 * sheet may never receive in that cycle; sheet-first is the protocol order.
 *
 * ## Lock
 * Concurrent `run()` calls share the in-flight promise (no SYNC_BUSY): the
 * caller gets the result of the cycle already running. A write made during
 * that cycle is picked up by the NEXT cycle (scheduler's job, S-05).
 *
 * ## Errors / backoff
 * `run()` never rejects; failures come back as `SyncResult.ok === false`.
 * - NETWORK / RATE_LIMIT / SERVER, BAD_RESPONSE and local (DB) errors are
 *   retryable: automatic runs wait 60 s → 2 min → 5 min → 15 min (cap)
 *   after consecutive failures; reset on success. (BAD_RESPONSE is retried
 *   because it also covers a deleted tab, which the next `ensureTabs`
 *   recreates.)
 * - AUTH / HEADER_MISMATCH are not retryable: automatic runs stop
 *   (`skipped: "halted"`) until a forced run (manual "Đồng bộ ngay").
 * - `run({ force: true })` bypasses backoff and halt, never the lock.
 * - Halt and backoff are persisted in `meta` (loaded when a runner is
 *   created: a restart / Android background task keeps respecting them);
 *   only a successful cycle clears them.
 * - Codes: SYNC_NETWORK (network/429/5xx), SYNC_AUTH, SYNC_HEADER_MISMATCH,
 *   SYNC_REMOTE (BAD_RESPONSE: Google rejected the request), INTERNAL
 *   (local DB / bug only).
 */
import { v4 as uuidv4 } from "uuid";
import { type JarsDb, type JarsTx, runTx } from "../db";
import {
  ERROR_CODES,
  ERROR_MESSAGES_VI,
  type JarsErrorCode,
} from "../domain/errors";
import type {
  Origin,
  SyncConflictCount,
  SyncLogEntry,
  SyncResult,
  SyncStatus,
} from "../domain/types";
import type { SyncRunner, SyncRunOptions } from "../local-data-service";
import { CLOCK_SKEW_HINT, isSheetsError } from "../sheets/errors";
import type { SheetsPort } from "../sheets/port";
import {
  CATEGORIES_RANGE,
  CATEGORIES_TAB,
  SHEET_TAB_SPECS,
  TAB_SYNC_LOG,
  TRANSACTIONS_RANGE,
  TRANSACTIONS_TAB,
} from "../sheets/specs";
import { formatVnDate, nowIso } from "../time";
import {
  applyLocalWrites,
  ensureDeviceId,
  getMeta,
  META_LAST_ERROR,
  META_LAST_ERROR_CODE,
  META_LAST_SYNC_AT,
  META_LAST_SYNC_STATUS,
  META_SYNC_BLOCKED_CODE,
  META_SYNC_BLOCKED_REASON,
  META_SYNC_FAILURES,
  META_SYNC_NEXT_ALLOWED_AT,
  readLocalSnapshot,
  setMeta,
} from "./local-store";
import {
  decodeLwwTab,
  LWW_TABLE_KEYS,
  LWW_TABLES,
  mapLwwKeys,
} from "./lww-tables";
import type { LwwRemoteRows, MalformedRemoteRow } from "./reconcile";
import {
  type CategoryRecord,
  orderedLocalWrites,
  reconcile,
  type SyncConflict,
  type SyncPlan,
  summarizePlan,
} from "./reconcile";
import { decodeCategoryTab, decodeTransactionTab } from "./row-codec";
import {
  appendRange,
  buildSheetWrites,
  checkHeader,
  encodeSyncLogRow,
  finalDisplayLookup,
} from "./sheet-writes";

/** Delays after the 1st, 2nd, 3rd, 4th+ consecutive retryable failure. */
export const SYNC_BACKOFF_MS: readonly number[] = [
  60_000, 120_000, 300_000, 900_000,
];

export const SYNC_LOG_RANGE = `${TAB_SYNC_LOG}!A:I`;

export type SyncRunnerEvent =
  | "cycle_ok"
  | "cycle_error"
  | "conflicts"
  | "local_writes_skipped"
  | "invalid_local_rows"
  | "sync_log_failed"
  | "meta_failed";

export interface SyncRunnerLog {
  level: "info" | "warn" | "error";
  event: SyncRunnerEvent;
  message: string;
  details?: unknown;
}

export interface SyncRunnerOptions {
  db: JarsDb;
  sheets: SheetsPort;
  origin: Origin;
  /**
   * Id for a DB that has none yet. `meta.device_id` always wins once stored
   * (generated with `newId` when neither exists).
   */
  deviceId?: string;
  /** ISO 8601 UTC clock (LWW fixups, durations, backoff). Default: real clock. */
  now?: () => string;
  newId?: () => string;
  onLog?: (log: SyncRunnerLog) => void;
  /** Diagnostics / tests: the plan of each cycle, before any write. */
  onPlan?: (plan: SyncPlan) => void;
  /** Override `SYNC_BACKOFF_MS` (tests). */
  backoffMs?: readonly number[];
  /** Entries kept for `status().recentLogs` (default 20). */
  recentLogLimit?: number;
}

interface Classified {
  code: JarsErrorCode;
  message: string;
  retryable: boolean;
  /** Re-check tabs/headers on the next cycle. */
  invalidateTabs: boolean;
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function classifySyncError(e: unknown): Classified {
  if (isSheetsError(e)) {
    switch (e.kind) {
      case "AUTH":
        return {
          code: "SYNC_AUTH",
          message: e.message.includes(CLOCK_SKEW_HINT)
            ? e.message
            : `${e.message} ${CLOCK_SKEW_HINT}`,
          retryable: false,
          invalidateTabs: false,
        };
      case "HEADER_MISMATCH":
        return {
          code: "SYNC_HEADER_MISMATCH",
          message: e.message,
          retryable: false,
          invalidateTabs: true,
        };
      case "BAD_RESPONSE":
        // 400 / 404 / unparseable reply: wrong spreadsheet id, deleted tab…
        return {
          code: "SYNC_REMOTE",
          message: e.message,
          retryable: true,
          invalidateTabs: true,
        };
      case "NETWORK":
      case "RATE_LIMIT":
      case "SERVER":
        return {
          code: "SYNC_NETWORK",
          message: e.message,
          retryable: true,
          invalidateTabs: false,
        };
    }
  }
  // Not from the Sheets layer: the local DB (or a bug) failed.
  return {
    code: "INTERNAL",
    message: `Lỗi đồng bộ cục bộ: ${errorText(e)}`,
    retryable: true,
    invalidateTabs: false,
  };
}

export function createSyncRunner(opts: SyncRunnerOptions): SyncRunner {
  const { db, sheets, origin } = opts;
  const now = opts.now ?? nowIso;
  const newId = opts.newId ?? (() => uuidv4());
  const backoff =
    opts.backoffMs && opts.backoffMs.length > 0
      ? opts.backoffMs
      : SYNC_BACKOFF_MS;
  const recentLimit = opts.recentLogLimit ?? 20;
  const log = (l: SyncRunnerLog) => {
    try {
      opts.onLog?.(l);
    } catch {
      // a broken logger must not break sync
    }
  };

  let deviceId: string | null = null;
  let tabsEnsured = false;
  let inFlight: Promise<SyncResult> | null = null;
  let lastResult: SyncResult | null = null;
  let failures = 0;
  let nextAllowedAtMs: number | null = null;
  let blocked: { code: JarsErrorCode; message: string } | null = null;
  const recentLogs: SyncLogEntry[] = [];
  let lastConflicts: SyncConflictCount[] = [];
  let lastSyncAt: string | null = null;
  /** Last error as persisted (a fresh runner has no `lastResult`). */
  let lastError: { code: string; message: string } | null = null;

  const ms = (iso: string) => Date.parse(iso);
  const isCode = (v: string): v is JarsErrorCode =>
    (ERROR_CODES as readonly string[]).includes(v);

  // Halt / backoff survive a restart (Android background task = fresh runner).
  try {
    const m = (k: string) => {
      const v = getMeta(db, k);
      return v === null || v === "" ? null : v;
    };
    lastSyncAt = m(META_LAST_SYNC_AT);
    const bc = m(META_SYNC_BLOCKED_CODE);
    if (bc !== null && isCode(bc)) {
      blocked = {
        code: bc,
        message: m(META_SYNC_BLOCKED_REASON) ?? ERROR_MESSAGES_VI[bc],
      };
    }
    const next = m(META_SYNC_NEXT_ALLOWED_AT);
    if (next !== null && Number.isFinite(ms(next))) nextAllowedAtMs = ms(next);
    const f = Number(m(META_SYNC_FAILURES) ?? "0");
    failures = Number.isSafeInteger(f) && f > 0 ? f : 0;
    const le = m(META_LAST_ERROR);
    if (le !== null) {
      lastError = { code: m(META_LAST_ERROR_CODE) ?? "INTERNAL", message: le };
    }
  } catch (e) {
    log({
      level: "warn",
      event: "meta_failed",
      message: `Không đọc được trạng thái đồng bộ: ${errorText(e)}`,
      details: e,
    });
  }

  interface GateState {
    blocked: { code: JarsErrorCode; message: string } | null;
    nextAllowedAtMs: number | null;
    failures: number;
  }
  const CLEAR_GATE: GateState = {
    blocked: null,
    nextAllowedAtMs: null,
    failures: 0,
  };

  function persistGateState(tx: JarsTx, g: GateState): void {
    setMeta(tx, META_SYNC_BLOCKED_CODE, g.blocked?.code ?? "");
    setMeta(tx, META_SYNC_BLOCKED_REASON, g.blocked?.message ?? "");
    setMeta(
      tx,
      META_SYNC_NEXT_ALLOWED_AT,
      g.nextAllowedAtMs === null
        ? ""
        : new Date(g.nextAllowedAtMs).toISOString(),
    );
    setMeta(tx, META_SYNC_FAILURES, String(g.failures));
  }

  function skippedResult(kind: "backoff" | "halted"): SyncResult {
    const at = now();
    const last = lastResult
      ? { code: lastResult.errorCode, message: lastResult.error }
      : lastError;
    let error: string;
    let code: string | null;
    if (kind === "halted" && blocked !== null) {
      code = blocked.code;
      error = `Đồng bộ đang dừng: ${blocked.message} Sửa cấu hình rồi bấm "Đồng bộ ngay".`;
    } else {
      code = last?.code ?? "SYNC_NETWORK";
      const next =
        nextAllowedAtMs === null
          ? ""
          : ` Lần thử tiếp theo lúc ${formatVnDate(new Date(nextAllowedAtMs).toISOString(), "time")}.`;
      error = `Đang chờ thử lại sau lỗi trước${last?.message ? ` (${last.message})` : ""}.${next}`;
    }
    return {
      ok: false,
      startedAt: at,
      pulled: 0,
      pushed: 0,
      conflicts: 0,
      durationMs: 0,
      errorCode: code,
      error,
      skipped: kind,
    };
  }

  function gate(): SyncResult | null {
    if (blocked !== null) return skippedResult("halted");
    if (nextAllowedAtMs !== null && ms(now()) < nextAllowedAtMs) {
      return skippedResult("backoff");
    }
    return null;
  }

  function rememberLog(entry: SyncLogEntry): void {
    recentLogs.unshift(entry);
    if (recentLogs.length > recentLimit) recentLogs.length = recentLimit;
  }

  async function appendSyncLog(entry: SyncLogEntry): Promise<void> {
    rememberLog(entry);
    try {
      await sheets.append(SYNC_LOG_RANGE, [encodeSyncLogRow(entry)]);
    } catch (e) {
      log({
        level: "warn",
        event: "sync_log_failed",
        message: `Không ghi được sync_log: ${errorText(e)}`,
        details: e,
      });
    }
  }

  async function cycle(): Promise<SyncResult> {
    const startedAt = now();
    let counts = { pulled: 0, pushed: 0, conflicts: 0 };
    try {
      deviceId ??= ensureDeviceId(db, newId, opts.deviceId);
      if (!tabsEnsured) {
        await sheets.ensureTabs(SHEET_TAB_SPECS);
        tabsEnsured = true;
      }
      // 1 read
      const [txRange, catRange, ...lwwRanges] = await sheets.batchGet([
        TRANSACTIONS_RANGE,
        CATEGORIES_RANGE,
        ...LWW_TABLE_KEYS.map((k) => LWW_TABLES[k].range),
      ]);
      const txRows = txRange?.values ?? [];
      const catRows = catRange?.values ?? [];
      checkHeader(TRANSACTIONS_TAB, txRows[0]);
      checkHeader(CATEGORIES_TAB, catRows[0]);
      const lwwValues = new Map(
        LWW_TABLE_KEYS.map((k, i) => [k, lwwRanges[i]?.values ?? []]),
      );
      for (const k of LWW_TABLE_KEYS) {
        checkHeader(LWW_TABLES[k].tab, lwwValues.get(k)?.[0]);
      }
      const rc = decodeCategoryTab(catRows.slice(1));
      const rt = decodeTransactionTab(txRows.slice(1));
      const malformed: MalformedRemoteRow[] = [
        ...rc.malformed,
        ...rt.malformed,
      ];
      const remoteLww: LwwRemoteRows = mapLwwKeys("remoteRows", (key) => {
        const d = decodeLwwTab(key, (lwwValues.get(key) ?? []).slice(1));
        malformed.push(...d.malformed);
        return d.rows;
      });

      const snapshot = readLocalSnapshot(db);
      if (snapshot.invalidLocal !== undefined) {
        log({
          level: "warn",
          event: "invalid_local_rows",
          message: `${snapshot.invalidLocal.length} bản ghi cục bộ hỏng (ô JSON), không đồng bộ.`,
          details: snapshot.invalidLocal,
        });
      }
      const plan = reconcile(
        {
          local: snapshot,
          remote: {
            ...remoteLww,
            categories: rc.rows,
            transactions: rt.rows,
            malformed,
          },
        },
        { now: now() },
      );
      const summary = summarizePlan(plan);
      try {
        opts.onPlan?.(plan);
      } catch {
        // diagnostics only
      }
      lastConflicts = countConflicts(plan.conflicts);
      if (plan.conflicts.length > 0) {
        log({
          level: "warn",
          event: "conflicts",
          message: conflictSummary(plan.conflicts),
          details: plan.conflicts,
        });
      }
      const writes = orderedLocalWrites(plan);

      // Final categories → human columns B / D of the transactions tab.
      // (A local rename landing mid-cycle is not reflected here: cosmetic,
      // the display columns refresh on that transaction's next push.)
      const finalCats = new Map<string, CategoryRecord>(
        snapshot.categories.map((c) => [c.id, c]),
      );
      for (const w of writes) {
        if (w.table === "categories") finalCats.set(w.record.id, w.record);
      }
      for (const c of plan.categories.pushAppend) finalCats.set(c.id, c);
      for (const u of plan.categories.pushUpdate) {
        finalCats.set(u.record.id, u.record);
      }

      // SHEET first: ≤ 11 writes. Appends are anchored at the last non-empty
      // row of THIS read (see `appendRange`): never into a gap above it.
      const sw = buildSheetWrites(
        plan,
        finalCats,
        finalDisplayLookup(plan, snapshot, finalCats),
      );
      await sheets.batchUpdate(sw.updates);
      await sheets.append(
        appendRange("categories", catRows.length),
        sw.appendCategories,
      );
      await sheets.append(
        appendRange("transactions", txRows.length),
        sw.appendTransactions,
      );
      for (const k of LWW_TABLE_KEYS) {
        await sheets.append(
          appendRange(LWW_TABLES[k].table, lwwValues.get(k)?.length ?? 0),
          sw.appendLww[k],
        );
      }

      // LOCAL last: one transaction, all or nothing (meta included)
      const applied = runTx(db, (tx) => {
        const r = applyLocalWrites(tx, writes, snapshot);
        setMeta(tx, META_LAST_SYNC_AT, startedAt);
        setMeta(tx, META_LAST_SYNC_STATUS, "ok");
        setMeta(tx, META_LAST_ERROR, "");
        setMeta(tx, META_LAST_ERROR_CODE, "");
        persistGateState(tx, CLEAR_GATE);
        return r;
      });
      // committed: only now drop halt / backoff
      failures = 0;
      nextAllowedAtMs = null;
      blocked = null;
      lastSyncAt = startedAt;
      lastError = null;
      if (applied.skipped.length > 0) {
        log({
          level: "info",
          event: "local_writes_skipped",
          message: `${applied.skipped.length} bản ghi đổi cục bộ trong lúc đồng bộ; sẽ đẩy lên ở chu kỳ sau.`,
          details: applied.skipped.map((w) => `${w.table}:${w.record.id}`),
        });
      }
      counts = {
        pulled: summary.pulled - applied.skipped.length,
        pushed: summary.pushed + sw.blanked.length,
        conflicts: summary.conflicts,
      };
      const result: SyncResult = {
        ok: true,
        startedAt,
        ...counts,
        durationMs: Math.max(0, ms(now()) - ms(startedAt)),
        errorCode: null,
        error: null,
      };
      lastResult = result;
      log({
        level: "info",
        event: "cycle_ok",
        message: `pulled ${counts.pulled}, pushed ${counts.pushed}, conflicts ${counts.conflicts}`,
      });
      if (counts.pulled + counts.pushed > 0) {
        await appendSyncLog(logEntry(result));
      }
      return result;
    } catch (e) {
      const c = classifySyncError(e);
      if (c.invalidateTabs) tabsEnsured = false;
      const finishedMs = ms(now());
      if (c.retryable) {
        failures += 1;
        const delay =
          backoff[Math.min(failures, backoff.length) - 1] ?? 900_000;
        nextAllowedAtMs = finishedMs + delay;
        // An existing halt (AUTH / HEADER_MISMATCH) is cleared only by a
        // successful cycle: a forced run that hits NETWORK keeps it.
      } else {
        failures = 0;
        nextAllowedAtMs = null;
        blocked = { code: c.code, message: c.message };
      }
      const result: SyncResult = {
        ok: false,
        startedAt,
        ...counts,
        durationMs: Math.max(0, finishedMs - ms(startedAt)),
        errorCode: c.code,
        error: c.message,
      };
      lastResult = result;
      lastError = { code: c.code, message: c.message };
      log({
        level: "error",
        event: "cycle_error",
        message: c.message,
        details: e,
      });
      try {
        runTx(db, (tx) => {
          setMeta(tx, META_LAST_SYNC_STATUS, "error");
          setMeta(tx, META_LAST_ERROR, c.message);
          setMeta(tx, META_LAST_ERROR_CODE, c.code);
          persistGateState(tx, { blocked, nextAllowedAtMs, failures });
        });
      } catch (me) {
        log({
          level: "warn",
          event: "meta_failed",
          message: `Không ghi được meta: ${errorText(me)}`,
          details: me,
        });
      }
      // Only into a sync_log tab this runner has verified (never after a
      // header mismatch, never before ensureTabs succeeded), and not for
      // AUTH / NETWORK: that append could only fail the same way and would
      // stretch run(). Those stay in status().recentLogs.
      const entry = logEntry(result);
      if (tabsEnsured && c.code !== "SYNC_AUTH" && c.code !== "SYNC_NETWORK") {
        await appendSyncLog(entry);
      } else {
        rememberLog(entry);
      }
      return result;
    }
  }

  function logEntry(r: SyncResult): SyncLogEntry {
    return {
      at: r.startedAt,
      origin,
      deviceId: deviceId ?? "",
      pulled: r.pulled,
      pushed: r.pushed,
      conflicts: r.conflicts,
      durationMs: r.durationMs,
      status: r.ok ? "ok" : "error",
      error: r.error,
    };
  }

  return {
    run(runOpts?: SyncRunOptions): Promise<SyncResult> {
      if (inFlight !== null) return inFlight;
      if (runOpts?.force !== true) {
        const skip = gate();
        if (skip !== null) return Promise.resolve(skip);
      }
      const p = cycle().finally(() => {
        inFlight = null;
      });
      inFlight = p;
      return p;
    },

    status(): SyncStatus {
      return {
        configured: true,
        running: inFlight !== null,
        lastSyncAt,
        lastResult,
        recentLogs: [...recentLogs],
        nextAllowedAt:
          nextAllowedAtMs === null
            ? null
            : new Date(nextAllowedAtMs).toISOString(),
        blockedReason: blocked?.message ?? null,
        conflicts: lastConflicts.map((c) => ({ ...c })),
      };
    },
  };
}

function countConflicts(
  conflicts: readonly SyncConflict[],
): SyncConflictCount[] {
  const n = new Map<string, number>();
  for (const c of conflicts) n.set(c.reason, (n.get(c.reason) ?? 0) + 1);
  return [...n]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([reason, count]) => ({ reason, count }));
}

function conflictSummary(conflicts: readonly SyncConflict[]): string {
  return countConflicts(conflicts)
    .map((c) => `${c.reason} × ${c.count}`)
    .join(", ");
}
