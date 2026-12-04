import { describe, expect, it } from "vitest";
import { installCryptoPolyfill } from "./crypto-polyfill";

const impl = <T extends ArrayBufferView | null>(a: T): T => a;

describe("installCryptoPolyfill", () => {
  it("installs crypto.getRandomValues when crypto is missing", () => {
    const host: { crypto?: { getRandomValues?: unknown } } = {};
    expect(installCryptoPolyfill(host, impl)).toBe(true);
    expect(typeof host.crypto?.getRandomValues).toBe("function");
  });

  it("fills a stub crypto object without getRandomValues", () => {
    const host: { crypto: { getRandomValues?: unknown } } = { crypto: {} };
    expect(installCryptoPolyfill(host, impl)).toBe(true);
    expect(typeof host.crypto.getRandomValues).toBe("function");
  });

  it("never replaces an existing getRandomValues", () => {
    const native = () => null;
    const host = { crypto: { getRandomValues: native } };
    expect(installCryptoPolyfill(host, impl)).toBe(false);
    expect(host.crypto.getRandomValues).toBe(native);
  });

  it("delegates to the given implementation", () => {
    const host: {
      crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array };
    } = {};
    installCryptoPolyfill(host, (a) => {
      if (a) (a as unknown as Uint8Array).fill(7);
      return a;
    });
    const bytes = new Uint8Array(4);
    host.crypto?.getRandomValues?.(bytes);
    expect(Array.from(bytes)).toEqual([7, 7, 7, 7]);
  });
});
