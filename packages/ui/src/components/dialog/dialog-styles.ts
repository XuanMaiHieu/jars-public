export type DialogVariant = "default" | "danger";

export interface DialogConfig {
  cancelLabel: string;
  confirmLabel: string;
  iconName: string | undefined;
}

/** Giá trị mặc định tiếng Việt cho Dialog (đặc biệt biến thể nguy hiểm theo `TrangThai.dc.html`). */
export function resolveDialogConfig({
  variant,
  icon,
  cancelLabel,
  confirmLabel,
}: {
  variant: DialogVariant;
  icon?: string | undefined;
  cancelLabel?: string | undefined;
  confirmLabel?: string | undefined;
}): DialogConfig {
  const trimmedIcon = icon?.trim();
  return {
    cancelLabel: cancelLabel ?? "Huỷ",
    confirmLabel: confirmLabel ?? (variant === "danger" ? "Xoá" : "Xác nhận"),
    iconName:
      trimmedIcon && trimmedIcon.length > 0
        ? trimmedIcon
        : variant === "danger"
          ? "delete"
          : undefined,
  };
}
