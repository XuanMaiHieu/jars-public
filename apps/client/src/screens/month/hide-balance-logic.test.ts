import { describe, expect, it, vi } from "vitest";
import {
  createHideBalanceStore,
  HIDDEN_BALANCE_TEXT,
  HIDDEN_HEADLINE_TEXT,
  HIDDEN_PNL_TEXT,
  maskBalanceText,
  maskOpeningText,
  parseHideBalance,
  serializeHideBalance,
} from "./hide-balance-logic";

describe("hide balance display logic", () => {
  it("only enables hiding for the stored value 1", () => {
    expect(parseHideBalance("1")).toBe(true);
    expect(parseHideBalance("0")).toBe(false);
    expect(parseHideBalance(null)).toBe(false);
    expect(parseHideBalance("true")).toBe(false);
    expect(serializeHideBalance(true)).toBe("1");
    expect(serializeHideBalance(false)).toBe("0");
  });

  it("masks headline, opening, and pnl values without changing visible values", () => {
    expect(maskBalanceText("−5.000", true)).toBe(HIDDEN_HEADLINE_TEXT);
    expect(maskBalanceText("120.000.000", false)).toBe("120.000.000");
    expect(maskOpeningText("100.000.000", true)).toBe(HIDDEN_BALANCE_TEXT);
    expect(maskOpeningText("100.000.000", false)).toBe("100.000.000");
    expect(HIDDEN_PNL_TEXT).toBe("••••");
  });

  it("reads sync on web, falls back to false on storage error, and notifies all subscribers", () => {
    const writes: string[] = [];
    const store = createHideBalanceStore({
      readSync: () => "1",
      write: (v) => {
        writes.push(v);
      },
    });
    expect(store.getSnapshot()).toBe(true);
    expect(store.getServerSnapshot()).toBe(false);

    const listenerA = vi.fn();
    const listenerB = vi.fn();
    const unsubA = store.subscribe(listenerA);
    const unsubB = store.subscribe(listenerB);

    store.toggle();
    expect(store.getSnapshot()).toBe(false);
    expect(writes).toEqual(["0"]);
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(listenerB).toHaveBeenCalledTimes(1);

    unsubA();
    store.setHidden(true);
    expect(store.getSnapshot()).toBe(true);
    expect(writes).toEqual(["0", "1"]);
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(listenerB).toHaveBeenCalledTimes(2);
    unsubB();

    const brokenStore = createHideBalanceStore({
      readSync: () => {
        throw new Error("denied");
      },
      write: () => {},
    });
    expect(brokenStore.getSnapshot()).toBe(false);
  });

  it("loads async preference on native without overriding user toggle", async () => {
    let resolveAsync!: (v: string | null) => void;
    const store = createHideBalanceStore({
      readAsync: () =>
        new Promise((r) => {
          resolveAsync = r;
        }),
      write: () => {},
    });
    const listener = vi.fn();
    const unsub = store.subscribe(listener);
    expect(store.getSnapshot()).toBe(false);
    resolveAsync("1");
    await Promise.resolve();
    expect(store.getSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();

    let resolveLate!: (v: string | null) => void;
    const racedStore = createHideBalanceStore({
      readAsync: () =>
        new Promise((r) => {
          resolveLate = r;
        }),
      write: () => {},
    });
    const racedUnsub = racedStore.subscribe(() => {});
    racedStore.setHidden(false);
    resolveLate("1");
    await Promise.resolve();
    expect(racedStore.getSnapshot()).toBe(false);
    racedUnsub();
  });
});
