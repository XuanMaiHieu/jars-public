/** Dòng phụ của một giao dịch: "ghi chú · giờ", hoặc chỉ "giờ" khi không có ghi chú. */
export function buildSubline(
  note: string | null | undefined,
  time: string,
): string {
  const n = note?.trim();
  return n ? `${n} · ${time}` : time;
}
