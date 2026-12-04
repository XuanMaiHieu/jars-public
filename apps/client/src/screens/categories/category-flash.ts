/**
 * Thông báo (toast) chờ hiển thị ở màn danh sách sau khi màn sửa đóng lại.
 * Màn sửa (route riêng trên mobile) đặt thông báo rồi `router.back()`; danh sách lấy ra khi được focus.
 */
let pending: string | null = null;

export function setCategoryFlash(message: string): void {
  pending = message;
}

export function takeCategoryFlash(): string | null {
  const m = pending;
  pending = null;
  return m;
}
