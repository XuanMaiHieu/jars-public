/**
 * Chiều cao "ổn định" dùng cho layout (cỡ phím tính…): iOS Safari co `window.innerHeight`
 * khi bàn phím ảo mở, làm layout co rồi bung lại gây giật. Khi đang focus ô nhập chữ thì
 * giữ nguyên chiều cao lớn nhất đã đo; chỉ cập nhật lại khi không còn ô nhập nào focus
 * (kể cả xoay màn / đổi kích thước thật).
 */
export function nextStableHeight(
  prev: number,
  current: number,
  inputFocused: boolean,
): number {
  if (!(current > 0)) return prev;
  if (inputFocused && prev > 0) return prev;
  return current;
}

/** Trì hoãn (ms) sau khi ô nhập mất focus trước khi coi là hết focus: chờ Safari trả viewport. */
export const BLUR_SETTLE_MS = 500;
