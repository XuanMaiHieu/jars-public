/** Loose on purpose: expo-crypto's signature is narrower than the DOM one. */
export type RandomFill = (array: never) => unknown;

interface CryptoHost {
  crypto?: { getRandomValues?: unknown } | undefined;
}

/**
 * Sets `host.crypto.getRandomValues` from `impl` when the runtime lacks one.
 * Returns true when it installed the polyfill. Never replaces a native one.
 */
export function installCryptoPolyfill(host: object, impl: RandomFill): boolean {
  const h = host as CryptoHost;
  if (typeof h.crypto?.getRandomValues === "function") return false;
  const wrapped = (array: ArrayBufferView | null) => impl(array as never);
  if (h.crypto) {
    // Some runtimes expose a `crypto` stub without getRandomValues.
    Object.defineProperty(h.crypto, "getRandomValues", {
      value: wrapped,
      configurable: true,
      writable: true,
    });
  } else {
    Object.defineProperty(host, "crypto", {
      value: { getRandomValues: wrapped },
      configurable: true,
      writable: true,
    });
  }
  return true;
}
