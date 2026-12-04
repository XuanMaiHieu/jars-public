import { addMonthsToDate, vnd } from "./jar-shared";

/** Loại mọi ký tự không phải số trước khi lưu state tiền tệ. */
export function vndInputDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Giữ thao tác xóa dấu ngăn cách như xóa chữ số đứng trước nó.
 * Những thay đổi khác vẫn chỉ giữ lại chữ số như ô tiền VND thông thường.
 */
export function nextVndInputDigits(
  prevDisplay: string,
  nextText: string,
): string {
  const digits = vndInputDigits(nextText);
  const removedOneSeparator =
    nextText.length === prevDisplay.length - 1 &&
    digits === vndInputDigits(prevDisplay);
  if (!removedOneSeparator) return digits;

  const changedAt = [...prevDisplay].findIndex(
    (char, index) => char !== nextText[index],
  );
  if (
    changedAt < 0 ||
    prevDisplay[changedAt] !== "." ||
    prevDisplay.slice(changedAt + 1) !== nextText.slice(changedAt)
  ) {
    return digits;
  }

  const digitIndex = vndInputDigits(prevDisplay.slice(0, changedAt)).length - 1;
  return digitIndex < 0
    ? digits
    : `${digits.slice(0, digitIndex)}${digits.slice(digitIndex + 1)}`;
}

/** Hiển thị state chữ số tiền VND, giữ ô rỗng khi chưa nhập. */
export function displayVndInput(digits: string): string {
  const cleaned = vndInputDigits(digits);
  return cleaned === "" ? "" : vnd(Number(cleaned));
}

/** Trả về chip hạn khi, và chỉ khi, hạn trùng chính xác ngày chip tạo ra. */
export function selectedGoalTerm(
  today: string,
  deadline: string | null,
  termOptions: readonly number[],
): number | null {
  if (!deadline) return null;
  return (
    termOptions.find(
      (termMonths) => addMonthsToDate(today, termMonths) === deadline,
    ) ?? null
  );
}
