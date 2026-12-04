import type { ToastOptions } from "@jars/ui/components";
import type { JarImpactModel } from "../jar-impact/jar-impact-logic";
import { vnd } from "../jars/jar-shared";

export interface BuildSaveToastParams {
  isEdit: boolean;
  jarImpact: JarImpactModel | null;
  staleNotice: string | null;
  billNotice?: string | null | undefined;
  onViewJar: (jarId: string) => void;
}

/**
 * Quyết định nội dung toast sau khi lưu giao dịch:
 * - Nếu là chi tiêu thuộc hũ: báo số dư hũ sau giao dịch kèm nút "Xem" (`V2FormHu.dc.html`).
 * - Ngược lại: giữ toast mặc định ("Đã lưu" hoặc kèm lời nhắc chốt số dư).
 */
export function buildSaveToastOptions({
  isEdit,
  jarImpact,
  staleNotice,
  billNotice,
  onViewJar,
}: BuildSaveToastParams): ToastOptions | string {
  if (jarImpact) {
    const prefix = isEdit ? "Đã lưu" : "Đã thêm";
    const base = `${prefix} · ${jarImpact.jarName} còn ${vnd(jarImpact.after)}`;
    const withBill = billNotice ? `${base} · ${billNotice}` : base;
    return {
      message: staleNotice ? `${withBill}. ${staleNotice}` : withBill,
      tone: "success",
      icon: "check_circle",
      actionLabel: "Xem",
      onAction: () => onViewJar(jarImpact.jarId),
    };
  }
  return staleNotice ? `Đã lưu. ${staleNotice}` : "Đã lưu";
}
