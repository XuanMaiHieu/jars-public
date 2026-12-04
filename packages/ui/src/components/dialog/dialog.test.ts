import { describe, expect, it } from "vitest";
import { resolveDialogConfig } from "./dialog-styles";

describe("dialog-styles", () => {
  it("provides Vietnamese default labels and delete icon for danger variant", () => {
    expect(resolveDialogConfig({ variant: "default" })).toEqual({
      cancelLabel: "Huỷ",
      confirmLabel: "Xác nhận",
      iconName: undefined,
    });

    expect(resolveDialogConfig({ variant: "danger" })).toEqual({
      cancelLabel: "Huỷ",
      confirmLabel: "Xoá",
      iconName: "delete",
    });
  });

  it("respects explicit labels and icons", () => {
    expect(
      resolveDialogConfig({
        variant: "danger",
        icon: "warning",
        cancelLabel: "Giữ lại",
        confirmLabel: "Xoá vĩnh viễn",
      }),
    ).toEqual({
      cancelLabel: "Giữ lại",
      confirmLabel: "Xoá vĩnh viễn",
      iconName: "warning",
    });
  });
});
