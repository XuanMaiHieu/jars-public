import type { JarsDb, JarsTx } from "./db-type";

/** Resolves to `never` for Promise-like `T`, so async callbacks fail to compile. */
export type NotPromise<T> = T extends PromiseLike<unknown> ? never : T;

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/**
 * The only way core opens a transaction (ADR 12). The callback MUST be
 * synchronous: better-sqlite3 throws on an async callback, while the expo
 * driver would commit immediately and silently lose atomicity.
 * - type level: an async callback makes the return type `never` (compile error);
 * - runtime: a thenable result throws inside the transaction, so it rolls back.
 * For a nested transaction (SAVEPOINT) call `tx.transaction(...)` inside.
 */
export function runTx<T>(db: JarsDb, fn: (tx: JarsTx) => NotPromise<T>): T {
  return db.transaction((tx) => {
    const result: unknown = fn(tx);
    if (isThenable(result)) {
      // Avoid an unhandled rejection from the discarded promise.
      result.then(undefined, () => undefined);
      throw new TypeError(
        "runTx: callback must be synchronous (returned a Promise); transaction rolled back",
      );
    }
    return result as T;
  });
}
