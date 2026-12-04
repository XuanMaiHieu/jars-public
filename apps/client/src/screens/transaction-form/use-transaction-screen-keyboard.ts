import { type CalcKey, calcKeyFromKeyboard } from "@jars/ui/components";
import { useEffect } from "react";
import { Platform } from "react-native";

/** Gắn phím tắt bàn phím thật cho form `screen` trên web. */
export function useTransactionScreenKeyboard(params: {
  enabled: boolean;
  blocked: boolean;
  onSave: () => void;
  onEquals: () => void;
  onPressKey: (key: CalcKey) => void;
}) {
  useEffect(() => {
    if (!params.enabled || Platform.OS !== "web") return;
    if (typeof document === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || el?.isContentEditable) {
        return;
      }
      if (params.blocked) return;
      if (e.key === "Enter") {
        if (e.repeat) return;
        e.preventDefault();
        params.onSave();
      } else if (e.key === "=") {
        e.preventDefault();
        params.onEquals();
      } else {
        const key = calcKeyFromKeyboard(e.key);
        if (key) {
          e.preventDefault();
          params.onPressKey(key);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
}
