/** Hàm thuần cho LineChart: mốc trục, đường path, nhãn tiền rút gọn. */

export interface NiceTicks {
  /** Giá trị lớn nhất của trục (bội của `step`, ≥ max truyền vào). */
  max: number;
  step: number;
  /** 0, step, 2·step, … max. */
  ticks: number[];
}

const MAX_INTERVALS = 4;

/** Mốc "đẹp" (1/2/5 × 10^k) cho trục Y, tối đa ~4 khoảng. `max ≤ 0` → trục 0 – 1tr. */
export function niceTicks(max: number): NiceTicks {
  if (!Number.isFinite(max) || max <= 0) {
    return { max: 1_000_000, step: 500_000, ticks: [0, 500_000, 1_000_000] };
  }
  const raw = max / MAX_INTERVALS;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let i = 0; i * step <= top; i++) ticks.push(i * step);
  return { max: top, step, ticks };
}

/** "0", "500k", "5tr", "1,5tr", "1,2tỷ". */
export function formatAxisMoney(n: number): string {
  const v = Math.abs(Math.round(n));
  if (v === 0) return "0";
  const compact = (div: number, unit: string) =>
    `${(Math.round(v / (div / 10)) / 10).toString().replace(".", ",")}${unit}`;
  if (v >= 1_000_000_000) return compact(1_000_000_000, "tỷ");
  if (v >= 1_000_000) return compact(1_000_000, "tr");
  return `${Math.round(v / 1000)}k`;
}

type Point = readonly [number, number];

/** Các đoạn liên tiếp không `null` (đường ngắt ở chỗ `null`). */
function runs(
  values: readonly (number | null)[],
  xAt: (i: number) => number,
  yAt: (v: number) => number,
): Point[][] {
  const out: Point[][] = [];
  let cur: Point[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (cur.length > 0) out.push(cur);
      cur = [];
    } else {
      cur.push([xAt(i), yAt(v)]);
    }
  });
  if (cur.length > 0) out.push(cur);
  return out;
}

const n1 = (x: number) => x.toFixed(1);

/** Path SVG của đường; điểm `null` không vẽ. Không có điểm → "". */
export function linePath(
  values: readonly (number | null)[],
  xAt: (i: number) => number,
  yAt: (v: number) => number,
): string {
  return runs(values, xAt, yAt)
    .map((run) =>
      run
        .map(([x, y], i) => `${i === 0 ? "M" : "L"}${n1(x)} ${n1(y)}`)
        .join(" "),
    )
    .join(" ");
}

/** Path vùng tô dưới đường, khép xuống `baseY`. Đoạn chỉ 1 điểm bị bỏ. */
export function areaPath(
  values: readonly (number | null)[],
  xAt: (i: number) => number,
  yAt: (v: number) => number,
  baseY: number,
): string {
  return runs(values, xAt, yAt)
    .filter((run) => run.length > 1)
    .map((run) => {
      const first = run[0] as Point;
      const last = run[run.length - 1] as Point;
      const line = run
        .map(([x, y], i) => `${i === 0 ? "M" : "L"}${n1(x)} ${n1(y)}`)
        .join(" ");
      return `${line} L${n1(last[0])} ${n1(baseY)} L${n1(first[0])} ${n1(baseY)} Z`;
    })
    .join(" ");
}

export interface DotSeries {
  values: readonly (number | null)[];
  color: string;
  dashed?: boolean | undefined;
}

export interface SelectedDot {
  index: number;
  color: string;
  value: number;
  /** prev = chấm nhỏ kỳ trước; solid = chấm đặc có viền; hollow = vòng rỗng (Thu). */
  kind: "prev" | "solid" | "hollow";
}

/**
 * Chấm ở điểm đang chọn, theo thứ tự vẽ: kỳ trước (nhỏ) → đường đặc → vòng rỗng "inc" sau
 * cùng để khi Chi và Thu trùng điểm vẫn thấy cả hai.
 */
export function selectedDots(
  series: readonly DotSeries[],
  sel: number,
): SelectedDot[] {
  const out: SelectedDot[] = [];
  const order: SelectedDot[][] = [[], [], []];
  series.forEach((s, index) => {
    const v = s.values[sel];
    if (v === null || v === undefined) return;
    if (s.dashed)
      order[0]?.push({ index, color: s.color, value: v, kind: "prev" });
    else if (s.color === "inc")
      order[2]?.push({ index, color: s.color, value: v, kind: "hollow" });
    else order[1]?.push({ index, color: s.color, value: v, kind: "solid" });
  });
  for (const g of order) out.push(...g);
  return out;
}
