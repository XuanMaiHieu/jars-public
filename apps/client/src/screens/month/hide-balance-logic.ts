export const HIDDEN_BALANCE_TEXT = "••••••";
export const HIDDEN_HEADLINE_TEXT = "••••••••";
export const HIDDEN_PNL_TEXT = "••••";

export function parseHideBalance(value: string | null): boolean {
  return value === "1";
}

export function serializeHideBalance(hidden: boolean): "1" | "0" {
  return hidden ? "1" : "0";
}

export function maskBalanceText(value: string, hidden: boolean): string {
  return hidden ? HIDDEN_HEADLINE_TEXT : value;
}

export function maskOpeningText(value: string, hidden: boolean): string {
  return hidden ? HIDDEN_BALANCE_TEXT : value;
}

export interface HideBalanceStorageAdapter {
  readSync?: (() => string | null) | undefined;
  readAsync?: (() => Promise<string | null>) | undefined;
  write: (value: string) => void | Promise<void>;
}

export interface HideBalanceStore {
  subscribe: (cb: () => void) => () => void;
  getSnapshot: () => boolean;
  getServerSnapshot: () => boolean;
  setHidden: (next: boolean) => void;
  toggle: () => void;
}

export function createHideBalanceStore(
  adapter: HideBalanceStorageAdapter,
): HideBalanceStore {
  let current = false;
  if (adapter.readSync) {
    try {
      current = parseHideBalance(adapter.readSync());
    } catch {
      current = false;
    }
  }
  let loaded = false;
  let userChanged = false;
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const ensureLoaded = () => {
    if (loaded || !adapter.readAsync) return;
    loaded = true;
    void adapter
      .readAsync()
      .then((raw) => {
        if (userChanged) return;
        const parsed = parseHideBalance(raw);
        if (parsed !== current) {
          current = parsed;
          emit();
        }
      })
      .catch(() => {
        // Bỏ qua lỗi đọc storage bất đồng bộ.
      });
  };

  const setHidden = (next: boolean) => {
    userChanged = true;
    if (next !== current) {
      current = next;
      emit();
    }
    void adapter.write(serializeHideBalance(next));
  };

  return {
    subscribe: (cb) => {
      ensureLoaded();
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    getSnapshot: () => current,
    getServerSnapshot: () => false,
    setHidden,
    toggle: () => setHidden(!current),
  };
}
