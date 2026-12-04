/**
 * Chỉnh ngày giờ VN (chuỗi `YYYY-MM-DDTHH:mm:ss+07:00`) bằng số học thuần,
 * không phụ thuộc múi giờ của máy.
 */
export interface VnParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const VN_ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

export function parseVnParts(vnIso: string): VnParts {
  const m = VN_ISO.exec(vnIso);
  if (!m) throw new Error(`Chuỗi ngày giờ VN không hợp lệ: "${vnIso}"`);
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
  };
}

export function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatVnParts(p: VnParts): string {
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:00+07:00`;
}

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

export interface DateTimeDelta {
  years?: number;
  months?: number;
  days?: number;
  hours?: number;
  minutes?: number;
}

/**
 * Cộng/trừ từng thành phần. Năm/tháng giữ nguyên ngày (kẹp về cuối tháng nếu
 * tháng mới ngắn hơn); ngày/giờ/phút tràn sang đơn vị lớn hơn như đồng hồ thật.
 */
export function shiftVnDateTime(vnIso: string, delta: DateTimeDelta): string {
  const p = parseVnParts(vnIso);
  let year = p.year + (delta.years ?? 0);
  let monthIndex = p.month - 1 + (delta.months ?? 0);
  year += Math.floor(monthIndex / 12);
  monthIndex = ((monthIndex % 12) + 12) % 12;
  const day = Math.min(p.day, daysIn(year, monthIndex + 1));
  const ms =
    Date.UTC(year, monthIndex, day, p.hour, p.minute) +
    (delta.days ?? 0) * 86_400_000 +
    (delta.hours ?? 0) * 3_600_000 +
    (delta.minutes ?? 0) * 60_000;
  const d = new Date(ms);
  const out: VnParts = {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
  if (out.year < MIN_YEAR || out.year > MAX_YEAR) return vnIso;
  return formatVnParts(out);
}

/** Đặt ngày (giữ giờ phút) về cùng ngày của `target`. */
export function withDateOf(vnIso: string, target: string): string {
  const t = parseVnParts(target);
  const p = parseVnParts(vnIso);
  return formatVnParts({ ...p, year: t.year, month: t.month, day: t.day });
}

/** Số ngày lệch giữa ngày của `vnIso` và ngày của `nowVnIso` (âm = quá khứ). */
export function dayOffset(vnIso: string, nowVnIso: string): number {
  const a = parseVnParts(vnIso);
  const b = parseVnParts(nowVnIso);
  return Math.round(
    (Date.UTC(a.year, a.month - 1, a.day) -
      Date.UTC(b.year, b.month - 1, b.day)) /
      86_400_000,
  );
}

/** "Hôm nay, 08:56" / "Hôm qua, 21:00" / "10/11/2026, 22:07". */
export function formatChip(vnIso: string, nowVnIso: string): string {
  const p = parseVnParts(vnIso);
  const time = `${pad(p.hour)}:${pad(p.minute)}`;
  const off = dayOffset(vnIso, nowVnIso);
  if (off === 0) return `Hôm nay, ${time}`;
  if (off === -1) return `Hôm qua, ${time}`;
  return `${pad(p.day)}/${pad(p.month)}/${pad(p.year, 4)}, ${time}`;
}
