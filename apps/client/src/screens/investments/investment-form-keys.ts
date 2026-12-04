import { type InvestmentAsset, isJarsError } from "@jars/core";
import { userMessage } from "../../data/errors";

export type DesktopFormKeyAction =
  | "none"
  | "step_up"
  | "step_down"
  | "submit"
  | "cancel"
  | "close_overlay";

/** Quy tắc phím tắt cho form Desktop: không cướp phím ở ô Ghi chú / tiền / hộp thoại. */
export function resolveDesktopFormKeyAction(input: {
  key: string;
  ctrlOrMetaOrAlt: boolean;
  repeat: boolean;
  inNote: boolean;
  inNonQtyInput: boolean;
  isButtonTarget: boolean;
  modalOpen: boolean;
  overlayOpen: boolean;
  canSubmit: boolean;
}): DesktopFormKeyAction {
  if (input.ctrlOrMetaOrAlt || input.modalOpen) return "none";
  if (input.key === "Escape") {
    return input.overlayOpen ? "close_overlay" : "cancel";
  }
  if (input.overlayOpen || input.inNote || input.inNonQtyInput) return "none";
  if (input.key === "ArrowUp") return "step_up";
  if (input.key === "ArrowDown") return "step_down";
  if (input.key === "Enter" && !input.repeat && !input.isButtonTarget) {
    return input.canSubmit ? "submit" : "none";
  }
  return "none";
}

/** Chuyển lỗi server (vd sửa lần mua làm âm lần bán sau) thành câu tiếng Việt rõ ràng. */
export function formatInvestmentActionError(
  e: unknown,
  opts: { action: "save" | "delete"; isEdit: boolean; asset?: InvestmentAsset },
): string {
  const assetWord = opts.asset === "silver" ? "bạc" : "vàng";
  if (isJarsError(e) && e.code === "VALIDATION") {
    const details =
      typeof e.details === "object" && e.details !== null
        ? (e.details as { heldMilli?: unknown })
        : null;
    const isNegativeHolding =
      (details !== null &&
        typeof details.heldMilli === "number" &&
        details.heldMilli < 0) ||
      e.message.includes("Bán quá số đang giữ");
    if (isNegativeHolding) {
      if (opts.action === "delete") {
        return `Không thể xoá lần mua này vì sẽ làm các lần bán sau vượt quá số ${assetWord} đang giữ.`;
      }
      return opts.isEdit
        ? `Không thể lưu vì thay đổi này làm các lần bán sau vượt quá số ${assetWord} đang giữ.`
        : `Không thể bán vượt quá số ${assetWord} đang giữ tại thời điểm này.`;
    }
  }
  return userMessage(e);
}
