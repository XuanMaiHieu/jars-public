import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { resolveDesktopFormKeyAction } from "./investment-form-keys";
import type { InvestmentFormController } from "./use-investment-form";

export function useDesktopFormKeys(f: InvestmentFormController) {
  const noteFocusedRef = useRef(false);
  const latestRef = useRef(f);
  latestRef.current = f;

  // Phím tắt web: ↑/↓ (±1 chỉ giữ phần lẻ), Enter (lưu), Esc (huỷ)
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const cur = latestRef.current;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isNoteEl =
        noteFocusedRef.current ||
        tag === "TEXTAREA" ||
        Boolean(target?.closest?.("[data-note-field='true']"));
      const isButtonTarget =
        tag === "BUTTON" || target?.getAttribute?.("role") === "button";
      const inputLabel = target?.getAttribute?.("aria-label");
      const inNonQtyInput =
        tag === "INPUT" &&
        inputLabel !== null &&
        inputLabel !== "Số chỉ" &&
        inputLabel !== "Số lượng";

      const action = resolveDesktopFormKeyAction({
        key: e.key,
        ctrlOrMetaOrAlt: e.ctrlKey || e.metaKey || e.altKey,
        repeat: e.repeat,
        inNote: isNoteEl,
        inNonQtyInput,
        isButtonTarget,
        modalOpen: cur.deleteOpen || cur.shopSheetOpen,
        overlayOpen: cur.overlay !== null,
        canSubmit: cur.canSubmit,
      });

      if (action === "none") return;
      e.preventDefault();
      if (action === "step_up") cur.handleStep(1);
      else if (action === "step_down") cur.handleStep(-1);
      else if (action === "submit") void cur.handleSave();
      else if (action === "close_overlay") cur.setOverlay(null);
      else if (action === "cancel") cur.close();
    };
    // Pha capture: TextInput của react-native-web gọi stopPropagation() cho keydown,
    // nên listener bubble trên document không nhận được phím khi đang focus ô Số chỉ.
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);

  return noteFocusedRef;
}
