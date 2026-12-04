/**
 * Chia danh sách thành các hàng đúng `columns` ô; hàng cuối được đệm `null`
 * để ô cuối không bị giãn rộng hơn các ô khác.
 */
export function toGridRows<T>(
  items: readonly T[],
  columns: number,
): (T | null)[][] {
  if (!Number.isInteger(columns) || columns < 1) {
    throw new RangeError(`columns phải là số nguyên >= 1, nhận ${columns}`);
  }
  const rows: (T | null)[][] = [];
  for (let i = 0; i < items.length; i += columns) {
    const row: (T | null)[] = items.slice(i, i + columns);
    while (row.length < columns) row.push(null);
    rows.push(row);
  }
  return rows;
}
