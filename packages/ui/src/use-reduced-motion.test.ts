import { describe, expect, it, vi } from "vitest";
import { useReducedMotion } from "./index";
import {
  type ReduceMotionSource,
  subscribeReducedMotion,
} from "./use-reduced-motion";

function createFakeSource(initialPromise: Promise<boolean>) {
  let listener: ((enabled: boolean) => void) | null = null;
  const remove = vi.fn(() => {
    listener = null;
  });
  const source: ReduceMotionSource = {
    isReduceMotionEnabled: () => initialPromise,
    addEventListener: (_eventName, handler) => {
      listener = handler;
      return { remove };
    },
  };
  return {
    source,
    emit: (enabled: boolean) => listener?.(enabled),
    remove,
  };
}

describe("useReducedMotion / subscribeReducedMotion", () => {
  it("exports useReducedMotion from @jars/ui without importing react-native at load time", () => {
    expect(typeof useReducedMotion).toBe("function");
  });

  it("reads initial state and listens to reduceMotionChanged", async () => {
    const { source, emit, remove } = createFakeSource(Promise.resolve(true));
    const onChange = vi.fn();

    const unsubscribe = subscribeReducedMotion(source, onChange);
    await Promise.resolve();

    expect(onChange).toHaveBeenCalledWith(true);

    emit(false);
    expect(onChange).toHaveBeenCalledWith(false);
    expect(onChange).toHaveBeenCalledTimes(2);

    unsubscribe();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("ignores rejected initial promise and stops notifying after unsubscribe", async () => {
    let resolveInitial!: (value: boolean) => void;
    const pending = new Promise<boolean>((resolve) => {
      resolveInitial = resolve;
    });
    const fake1 = createFakeSource(pending);
    const onChange1 = vi.fn();
    const unsub1 = subscribeReducedMotion(fake1.source, onChange1);

    unsub1();
    resolveInitial(true);
    fake1.emit(true);
    await Promise.resolve();
    expect(onChange1).not.toHaveBeenCalled();

    const fake2 = createFakeSource(Promise.reject(new Error("unavailable")));
    const onChange2 = vi.fn();
    const unsub2 = subscribeReducedMotion(fake2.source, onChange2);
    await Promise.resolve();
    await Promise.resolve();
    expect(onChange2).not.toHaveBeenCalled();
    unsub2();
  });
});
