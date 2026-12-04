import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { createHideBalanceStore } from "../screens/month/hide-balance-logic";
import { STORAGE_KEYS, storage } from "./storage";

const hideBalanceStore = createHideBalanceStore({
  readSync: () => {
    if (Platform.OS !== "web" || typeof localStorage === "undefined") {
      return null;
    }
    return localStorage.getItem(STORAGE_KEYS.hideBalance);
  },
  readAsync:
    Platform.OS === "web"
      ? undefined
      : () => storage.getItem(STORAGE_KEYS.hideBalance),
  write: (value) => storage.setItem(STORAGE_KEYS.hideBalance, value),
});

export const setHideBalance = hideBalanceStore.setHidden;
export const toggleHideBalance = hideBalanceStore.toggle;

export function useHideBalance() {
  const hidden = useSyncExternalStore(
    hideBalanceStore.subscribe,
    hideBalanceStore.getSnapshot,
    hideBalanceStore.getServerSnapshot,
  );
  return {
    hidden,
    toggle: hideBalanceStore.toggle,
    setHidden: hideBalanceStore.setHidden,
  };
}
