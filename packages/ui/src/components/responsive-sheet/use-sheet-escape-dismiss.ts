import { useEffect, useRef } from "react";
import { Platform } from "react-native";

/** Đóng lớp phủ bằng Esc trên web, kể cả với sheet có nội dung riêng. */
export function useSheetEscapeDismiss(visible: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!visible || Platform.OS !== "web") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    // Pha capture: TextInput của react-native-web gọi stopPropagation() cho keydown.
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [visible]);
}
