export type ScreenState = "loading" | "error" | "empty" | "ready";

export interface ScreenStateInput<T> {
  isPending: boolean;
  isError: boolean;
  data: T | undefined;
  /** Khi đang refetch sau lỗi (`isError && isFetching && data === undefined`), ưu tiên hiển thị loading. */
  isFetching?: boolean | undefined;
  /**
   * Trả `true` khi dữ liệu đã tải thành công nhưng rỗng / không tìm thấy.
   * Mặc định coi mảng rỗng là `"empty"`.
   */
  isEmpty?: boolean | ((data: T) => boolean) | undefined;
}

/**
 * Chọn trạng thái hiển thị chuẩn cho màn hình / khối dữ liệu:
 * `"loading"` → `"error"` → `"empty"` → `"ready"`.
 * `"error"` chỉ khi chưa có dữ liệu nào; refetch lỗi khi đã có dữ liệu vẫn trả `"ready"`/`"empty"`.
 */
export function screenState<T>({
  isPending,
  isError,
  data,
  isFetching = false,
  isEmpty,
}: ScreenStateInput<T>): ScreenState {
  if (isPending || (isError && isFetching && data === undefined)) {
    return "loading";
  }
  // Có dữ liệu cũ mà refetch lỗi → giữ dữ liệu (không gỡ danh sách/form đang nhập).
  if (data === undefined) {
    return "error";
  }
  const empty =
    typeof isEmpty === "function"
      ? isEmpty(data)
      : isEmpty !== undefined
        ? isEmpty
        : Array.isArray(data) && data.length === 0;
  return empty ? "empty" : "ready";
}
