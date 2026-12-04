/**
 * Dãy điểm để vẽ đường. `cumulative`: cộng dồn. `cutAt`: chỉ số bucket "hôm
 * nay"; điểm sau đó là `null` (đường dừng ở hôm nay). `null` = không cắt.
 */
export function buildSeries(
  buckets: readonly number[],
  opts: { cumulative: boolean; cutAt: number | null },
): (number | null)[] {
  let total = 0;
  return buckets.map((v, i) => {
    total += v;
    if (opts.cutAt !== null && i > opts.cutAt) return null;
    return opts.cumulative ? total : v;
  });
}

/** % thay đổi làm tròn tới số nguyên; `null` khi `prev = 0`. */
export function percentChange(cur: number, prev: number): number | null {
  if (prev === 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}
