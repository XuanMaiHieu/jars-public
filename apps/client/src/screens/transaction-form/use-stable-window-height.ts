import { useEffect, useRef, useState } from "react";
import { Platform, useWindowDimensions } from "react-native";
import { BLUR_SETTLE_MS, nextStableHeight } from "./stable-height-logic";

function isTextField(el: EventTarget | null): boolean {
  const tag = (el as HTMLElement | null)?.tagName;
  return tag === "INPUT" || tag === "TEXTAREA";
}

/**
 * Chiều cao cửa sổ không co theo bàn phím ảo (xem `nextStableHeight`). Trên web còn:
 * khi ô nhập mất focus mà trang đã bị Safari cuộn lên để lộ ô nhập thì cuộn về đầu ngay.
 */
export function useStableWindowHeight(): number {
  const { height } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const stable = useRef(height);
  stable.current = nextStableHeight(stable.current, height, focused);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onIn = (e: FocusEvent) => {
      if (!isTextField(e.target)) return;
      if (timer) clearTimeout(timer);
      setFocused(true);
    };
    const onOut = (e: FocusEvent) => {
      if (!isTextField(e.target)) return;
      if (window.scrollY !== 0 || document.documentElement.scrollTop !== 0) {
        window.scrollTo(0, 0);
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setFocused(false);
        if (window.scrollY !== 0) window.scrollTo(0, 0);
      }, BLUR_SETTLE_MS);
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return stable.current;
}
