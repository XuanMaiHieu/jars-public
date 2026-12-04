import { useEffect, useState } from "react";

export interface Debouncer<T> {
  /** Hẹn gọi `fire(value)` sau `delayMs`; lần gọi mới huỷ lần hẹn trước. */
  push: (value: T) => void;
  cancel: () => void;
}

/** Bộ debounce thuần (không phụ thuộc React) để test bằng đồng hồ giả. */
export function createDebouncer<T>(
  delayMs: number,
  fire: (value: T) => void,
): Debouncer<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  return {
    push: (value) => {
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        fire(value);
      }, delayMs);
    },
    cancel,
  };
}

/** Giá trị đã "lắng" sau `delayMs` kể từ lần đổi cuối. Lần đầu trả ngay giá trị ban đầu. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const d = createDebouncer<T>(delayMs, setDebounced);
    d.push(value);
    return d.cancel;
  }, [value, delayMs]);
  return debounced;
}
