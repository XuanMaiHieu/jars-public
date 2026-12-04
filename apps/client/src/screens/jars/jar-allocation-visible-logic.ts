import type { AllocationPreview } from "@jars/core";

/** Dòng 0 đồng chỉ phục vụ tính toán quota, không hiển thị trong sheet chia. */
export function visibleAllocationLines(
  preview: AllocationPreview,
): AllocationPreview["lines"] {
  return preview.lines.filter((line) => line.amount !== 0);
}

/** Lọc dòng thuộc hũ đang mở sau khi bỏ các dòng 0 đồng. */
export function visibleOpenAllocationLines(
  preview: AllocationPreview,
  openJars: ReadonlyMap<string, unknown>,
): AllocationPreview["lines"] {
  return visibleAllocationLines(preview).filter((line) =>
    openJars.has(line.jarId),
  );
}

/** Giữ dòng đã sửa hoặc còn thiếu, kể cả khi khoản phân bổ hiện tại bằng 0. */
export function visibleSplitRows<
  T extends { amount: number; edited: boolean; lack: number },
>(rows: T[]): T[] {
  const visible = rows.filter(
    (row) => row.amount !== 0 || row.edited || row.lack > 0,
  );
  return visible.length > 0 ? visible : rows;
}
