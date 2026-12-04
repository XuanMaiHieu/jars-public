import { breakpoints } from "../../tokens";

/** Lưới thẻ: một cột trên điện thoại, hai cột từ tablet. */
export function responsiveCardGridColumns(width: number): 1 | 2 {
  return width >= breakpoints.tablet ? 2 : 1;
}

export function responsiveCardGridItemStyle(width: number): {
  width: "100%" | "48.5%";
  minWidth?: number;
  flexGrow?: number;
} {
  return responsiveCardGridColumns(width) === 1
    ? { width: "100%" }
    : { width: "48.5%", minWidth: 250, flexGrow: 1 };
}

/** Ô đệm giữ thẻ lẻ ở hàng cuối cùng cùng bề rộng với các thẻ khác. */
export function responsiveCardGridFillerCount(
  count: number,
  width: number,
): 0 | 1 {
  return responsiveCardGridColumns(width) === 2 && count % 2 === 1 ? 1 : 0;
}
