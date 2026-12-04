import {
  responsiveCardGridColumns,
  responsiveCardGridFillerCount,
  responsiveCardGridItemStyle,
} from "@jars/ui";

/** Số cột hũ: một cột đủ rộng trước tablet, hai cột từ tablet. */
export function jarGridColumns(width: number): 1 | 2 {
  return responsiveCardGridColumns(width);
}

export function jarCardContainerStyle(width: number): {
  width: "100%" | "48.5%";
  minWidth?: number;
  flexGrow?: number;
} {
  return responsiveCardGridItemStyle(width);
}

/** Số ô đệm trống cuối lưới để thẻ lẻ hàng cuối không bị flexGrow kéo rộng hết hàng. */
export function jarGridFillerCount(count: number, width: number): 0 | 1 {
  return responsiveCardGridFillerCount(count, width);
}

/** Độ rộng panel chi tiết bên phải trên desktop. */
export function jarDetailPanelWidth(width: number): number {
  return width >= 1280 ? 500 : 400;
}

/** Style lưới 1 hoặc 2 cột cho danh sách thẻ hũ chi tiêu. */
export function jarGridRowStyle(width: number) {
  const twoCols = jarGridColumns(width) === 2;
  return {
    flexDirection: twoCols ? ("row" as const) : ("column" as const),
    flexWrap: "wrap" as const,
    gap: twoCols ? 12 : 10,
  };
}
