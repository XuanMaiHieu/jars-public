import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDebouncer } from "./use-debounced-value";

describe("createDebouncer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("chỉ gọi một lần với giá trị cuối sau 250 ms", () => {
    const fire = vi.fn();
    const d = createDebouncer<string>(250, fire);
    d.push("b");
    vi.advanceTimersByTime(200);
    d.push("bu");
    vi.advanceTimersByTime(200);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(fire).toHaveBeenCalledTimes(1);
    expect(fire).toHaveBeenCalledWith("bu");
  });

  it("cancel huỷ lần hẹn đang chờ", () => {
    const fire = vi.fn();
    const d = createDebouncer<number>(250, fire);
    d.push(1);
    d.cancel();
    vi.advanceTimersByTime(1000);
    expect(fire).not.toHaveBeenCalled();
  });

  it("gọi lại được sau khi đã bắn", () => {
    const fire = vi.fn();
    const d = createDebouncer<number>(250, fire);
    d.push(1);
    vi.advanceTimersByTime(250);
    d.push(2);
    vi.advanceTimersByTime(250);
    expect(fire.mock.calls).toEqual([[1], [2]]);
  });
});
