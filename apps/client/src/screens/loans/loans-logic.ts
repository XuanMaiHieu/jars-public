import {
  formatVnDate,
  formatVnd,
  type LoanConversionInput,
  type LoanDirection,
  type LoanEntry,
  type LoanEntryKind,
  type LoanEntryListItem,
  type LoanInput,
  type LoanLikeTransaction,
  type LoanView,
} from "@jars/core";
import type { UiColor } from "@jars/ui/components";
import { parseDmy } from "../jars/jar-shared";

/* ------------------------------------------------------------------ */
/* Định dạng nhỏ                                                        */
/* ------------------------------------------------------------------ */

/** Số tiền không ký hiệu: `5.920.000`. */
export function vnd(n: number): string {
  return formatVnd(n, { symbol: false });
}

/** `YYYY-MM-DD` → `dd/mm`. */
export function dm(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** `YYYY-MM-DD` → `dd/mm/yyyy`. */
export function dmy(date: string): string {
  return `${dm(date)}/${date.slice(0, 4)}`;
}

/** ISO có offset → `dd/mm/yyyy` giờ VN. */
export function isoDmy(iso: string): string {
  return formatVnDate(iso, "short");
}

/* ------------------------------------------------------------------ */
/* Chiều (cho mượn / đi vay)                                            */
/* ------------------------------------------------------------------ */

export function directionLabel(d: LoanDirection): string {
  return d === "lend" ? "Cho mượn" : "Đi vay";
}

/** Nhãn dưới số còn nợ ở thẻ danh sách. */
export function outstandingCaption(d: LoanDirection): string {
  return d === "lend" ? "còn nợ bạn" : "bạn còn nợ";
}

/**
 * Tác động lên Số dư của một lần ghi (PRD-05 §2):
 * lend gốc −, lend trả +, borrow gốc +, borrow trả −, xoá nợ 0.
 */
export function entryEffect(
  direction: LoanDirection,
  kind: LoanEntryKind,
  amount: number,
): number {
  if (kind === "forgive") return 0;
  const moneyIn =
    (direction === "lend" && kind === "repayment") ||
    (direction === "borrow" && kind === "principal");
  return moneyIn ? amount : -amount;
}

/** `+5.000` / `−5.000` / `0`. */
export function signedVnd(n: number): string {
  return formatVnd(n, { sign: "always", symbol: false });
}

/* ------------------------------------------------------------------ */
/* Danh sách                                                            */
/* ------------------------------------------------------------------ */

export interface LoanGroups {
  open: LoanView[];
  done: LoanView[];
}

/**
 * Nhóm "Đang mở" / "Đã xong". Đang mở: có hạn trả thì hạn gần nhất lên trước,
 * không hạn xếp sau (mới ghi nhất trước). Đã xong: mới ghi nhất trước.
 */
export function groupLoans(loans: readonly LoanView[]): LoanGroups {
  const byLast = (a: LoanView, b: LoanView) =>
    (b.lastAt ?? "").localeCompare(a.lastAt ?? "");
  const open = loans
    .filter((l) => l.status !== "settled")
    .sort((a, b) => {
      if (a.dueDate !== null && b.dueDate !== null) {
        return a.dueDate.localeCompare(b.dueDate) || byLast(a, b);
      }
      if (a.dueDate !== null) return -1;
      if (b.dueDate !== null) return 1;
      return byLast(a, b);
    });
  const done = loans.filter((l) => l.status === "settled").sort(byLast);
  return { open, done };
}

export interface DueLabel {
  text: string;
  color: UiColor;
  icon: string;
}

/** Nhãn hạn trả: "Hẹn 20/11 · còn 3 ngày" / "· quá hạn 2 ngày" / "· hôm nay". */
export function dueLabel(
  l: Pick<LoanView, "status" | "dueDate" | "daysToDue">,
): DueLabel {
  if (l.status === "settled") {
    return { text: "Đã xong", color: "ok", icon: "task_alt" };
  }
  if (l.dueDate === null || l.daysToDue === null) {
    return { text: "Không hẹn trả", color: "tx3", icon: "event" };
  }
  const head = `Hẹn ${dm(l.dueDate)}`;
  const n = l.daysToDue;
  if (n < 0) {
    return {
      text: `${head} · quá hạn ${-n} ngày`,
      color: "err",
      icon: "event_busy",
    };
  }
  if (n === 0) {
    return { text: `${head} · hôm nay`, color: "warn", icon: "event" };
  }
  return {
    text: `${head} · còn ${n} ngày`,
    color: l.status === "due_soon" ? "warn" : "tx2",
    icon: "event",
  };
}

/** Phần trăm đã trả (kể cả phần đã xoá nợ), 0–100. */
export function paidPercent(
  l: Pick<LoanView, "principal" | "outstanding">,
): number {
  if (l.principal <= 0) return 0;
  const pct = Math.round(((l.principal - l.outstanding) / l.principal) * 100);
  return Math.min(100, Math.max(0, pct));
}

/** Dòng phụ của thẻ: "Cho mượn · 5 lần ghi, từ 17/03/2024". */
export function loanSubline(
  l: Pick<LoanView, "direction" | "firstAt" | "entryCount">,
): string {
  const dir = directionLabel(l.direction);
  if (l.firstAt === null) return dir;
  const from = isoDmy(l.firstAt);
  return l.entryCount <= 1
    ? `${dir} · ${from}`
    : `${dir} · ${l.entryCount} lần ghi, từ ${from}`;
}

export function loanAria(l: LoanView): string {
  const due = dueLabel(l);
  return l.status === "settled"
    ? `${l.person}, đã xong`
    : `${l.person} ${outstandingCaption(l.direction)} ${vnd(l.outstanding)} đồng, ${due.text}`;
}

export interface LoanTotals {
  owedToMe: number;
  owedToMePeople: number;
  owedToMeNearest: string | null;
  iOwe: number;
  iOwePeople: number;
  iOweNearest: string | null;
}

/** Tổng hai thẻ đầu danh sách (chỉ khoản đang mở). */
export function loanTotals(loans: readonly LoanView[]): LoanTotals {
  const side = (dir: LoanDirection) => {
    const list = loans.filter(
      (l) => l.direction === dir && l.status !== "settled",
    );
    const people = new Set(list.map((l) => l.person.trim().toLowerCase()));
    const dues = list
      .map((l) => l.dueDate)
      .filter((d): d is string => d !== null)
      .sort();
    return {
      total: list.reduce((a, l) => a + l.outstanding, 0),
      people: people.size,
      nearest: dues[0] ?? null,
    };
  };
  const a = side("lend");
  const b = side("borrow");
  return {
    owedToMe: a.total,
    owedToMePeople: a.people,
    owedToMeNearest: a.nearest,
    iOwe: b.total,
    iOwePeople: b.people,
    iOweNearest: b.nearest,
  };
}

/** "1 người · hạn gần nhất 20/11" / "không có". */
export function totalsSub(people: number, nearest: string | null): string {
  if (people === 0) return "không có";
  return nearest === null
    ? `${people} người`
    : `${people} người · hạn gần nhất ${dm(nearest)}`;
}

/* ------------------------------------------------------------------ */
/* Ghi nhận trả / cho mượn thêm                                         */
/* ------------------------------------------------------------------ */

export interface QuickAmounts {
  /** Một nửa còn nợ, làm tròn nghìn; null khi không có nghĩa (0 hoặc bằng cả khoản). */
  half: number | null;
  all: number;
}

/** Nút nhanh "Một nửa" / "Trả hết" (design V2MuonNoChiTiet). */
export function quickAmounts(outstanding: number): QuickAmounts {
  const half = Math.round(outstanding / 2 / 1000) * 1000;
  return {
    half: half > 0 && half < outstanding ? half : null,
    all: outstanding,
  };
}

/** Id của lần ghi vừa thêm = id có ở `after` mà `before` chưa có. */
export function newEntryId(
  before: readonly Pick<LoanEntry, "id">[],
  after: readonly Pick<LoanEntry, "id">[],
): string | null {
  const seen = new Set(before.map((e) => e.id));
  return after.find((e) => !seen.has(e.id))?.id ?? null;
}

/* ------------------------------------------------------------------ */
/* Dòng thời gian trong chi tiết + dòng ở màn Tháng                     */
/* ------------------------------------------------------------------ */

export interface EntryRowModel {
  id: string;
  icon: string;
  /** Màu icon / số tiền. */
  tone: UiColor;
  title: string;
  sub: string;
  amountText: string;
}

function effectSub(date: string, effect: number): string {
  return `${date} · ${effect === 0 ? "Số dư không đổi" : `Số dư ${signedVnd(effect)}`}`;
}

/** Một dòng của "Các lần ghi" trong chi tiết khoản. */
export function entryRow(
  e: Pick<LoanEntry, "id" | "kind" | "amount" | "occurredAt" | "note">,
  loan: { person: string; direction: LoanDirection },
): EntryRowModel {
  const effect = entryEffect(loan.direction, e.kind, e.amount);
  const sub = effectSub(isoDmy(e.occurredAt), effect);
  if (e.kind === "forgive") {
    return {
      id: e.id,
      icon: "do_not_disturb_on",
      tone: "tx3",
      title: "Xoá nợ",
      sub,
      amountText: vnd(e.amount),
    };
  }
  const lend = loan.direction === "lend";
  const title =
    e.kind === "repayment"
      ? lend
        ? `${loan.person} trả`
        : `Trả ${loan.person}`
      : (e.note ?? (lend ? "Cho mượn" : "Đi vay"));
  return {
    id: e.id,
    icon: effect > 0 ? "call_received" : "call_made",
    tone: effect > 0 ? "inc" : "tx",
    title,
    sub,
    amountText: signedVnd(effect),
  };
}

/** Dòng lần ghi mượn/nợ xen trong danh sách ngày màn Tháng. */
export interface LoanDayRow {
  loanId: string;
  title: string;
  /** Nhãn phân loại ngắn gắn cạnh tiêu đề: "Cho mượn" / "Thu nợ" / "Đi vay" / "Trả nợ" / "Xoá nợ". */
  badge: string;
  /** Icon Material Symbols phân biệt lần ghi thường và xoá nợ. */
  icon: "handshake" | "do_not_disturb_on";
  /** Ghi chú riêng của lần ghi (đã trim), hoặc null. */
  note: string | null;
  /** "Cho mượn · không tính chi/thu". */
  sub: string;
  /** Dòng phụ hiển thị trên mobile (gồm ghi chú nếu có). */
  mobileSub: string;
  /** Cột ghi chú hiển thị trên desktop. */
  desktopNote: string;
  /** Chú thích tác động số dư dưới số tiền trên mobile. */
  balanceCaption: string;
  /** Có dấu theo `balanceEffect`; xoá nợ (0) hiện số tiền không dấu. */
  amountText: string;
  /** `inc` khi số dư tăng, `tx2` còn lại. */
  tone: UiColor;
}

export function loanDayRow(item: LoanEntryListItem): LoanDayRow {
  const { person, direction } = item.loan;
  const lend = direction === "lend";
  const title =
    item.kind === "forgive"
      ? `Xoá nợ ${person}`
      : item.kind === "repayment"
        ? lend
          ? `${person} trả`
          : `Trả ${person}`
        : lend
          ? `Cho ${person} mượn`
          : `Vay ${person}`;
  const badge =
    item.kind === "forgive"
      ? "Xoá nợ"
      : item.kind === "repayment"
        ? lend
          ? "Thu nợ"
          : "Trả nợ"
        : lend
          ? "Cho mượn"
          : "Đi vay";
  const icon = item.kind === "forgive" ? "do_not_disturb_on" : "handshake";
  const trimmedNote = item.note?.trim() ?? "";
  const note = trimmedNote.length > 0 ? trimmedNote : null;
  const sub = `${directionLabel(direction)} · không tính chi/thu`;
  return {
    loanId: item.loanId,
    title,
    badge,
    icon,
    note,
    sub,
    mobileSub: note ? `${note} · không tính chi/thu` : sub,
    desktopNote: note
      ? `${note} · Không tính thu/chi`
      : "Không tính vào Thu/Chi",
    balanceCaption:
      item.balanceEffect === 0 ? "không đổi số dư" : "chỉ đổi số dư",
    amountText:
      item.balanceEffect === 0
        ? vnd(item.amount)
        : signedVnd(item.balanceEffect),
    tone: item.balanceEffect > 0 ? "inc" : "tx2",
  };
}

/* ------------------------------------------------------------------ */
/* Chuyển dữ liệu cũ (PRD-05 §4)                                        */
/* ------------------------------------------------------------------ */

export interface ConvertRow {
  transactionId: string;
  note: string;
  /** "Đột xuất · 10/11/2026". */
  sub: string;
  amount: number;
  /** Tên người, sửa được; rỗng nếu không tách được. */
  person: string;
  /** `YYYY-MM-DD` hoặc null, lấy từ candidate. */
  dueDate: string | null;
  on: boolean;
}

/** Candidate → dòng trong sheet; mặc định tick hết. */
export function candidateRows(
  candidates: readonly LoanLikeTransaction[],
): ConvertRow[] {
  return candidates.map((c) => ({
    transactionId: c.transaction.id,
    note: c.transaction.note ?? "",
    sub: `${c.transaction.category.name} · ${formatVnDate(c.transaction.occurredAt, "short")}`,
    amount: c.transaction.amount,
    person: c.person ?? "",
    dueDate: c.dueDate,
    on: true,
  }));
}

export function selectedRows(rows: readonly ConvertRow[]): ConvertRow[] {
  return rows.filter((r) => r.on);
}

/** Lỗi chặn nút Chuyển: chưa chọn dòng nào, hoặc dòng đã chọn thiếu tên. */
export function convertIssue(rows: readonly ConvertRow[]): string | null {
  const sel = selectedRows(rows);
  if (sel.length === 0) return "Chọn ít nhất một giao dịch.";
  if (sel.some((r) => r.person.trim() === "")) {
    return "Nhập tên người cho mỗi giao dịch đã chọn.";
  }
  return null;
}

export function convertInput(rows: readonly ConvertRow[]): LoanConversionInput {
  return {
    items: selectedRows(rows).map((r) => ({
      transactionId: r.transactionId,
      person: r.person.trim(),
      dueDate: r.dueDate,
    })),
  };
}

export function convertLabel(rows: readonly ConvertRow[]): string {
  const sel = selectedRows(rows);
  const total = sel.reduce((a, r) => a + r.amount, 0);
  return `Chuyển ${sel.length} giao dịch · ${vnd(total)}`;
}

/** Dòng giải thích hạn trả (nếu có dòng đã chọn mang ngày hẹn). */
export function convertDueNote(rows: readonly ConvertRow[]): string | null {
  const dues = [
    ...new Set(
      selectedRows(rows).flatMap((r) => (r.dueDate ? [r.dueDate] : [])),
    ),
  ].sort();
  const first = dues[0];
  if (first === undefined) return null;
  return `Ghi chú "hẹn trả ${dm(first)}" → đặt hạn trả ${dmy(first)}.`;
}

/** Dòng mô tả ở banner: `"Người mượn A…" trong Đột xuất, tổng 5.920.000.` */
export function bannerDetail(
  candidates: readonly LoanLikeTransaction[],
): string {
  const first = candidates[0];
  if (!first) return "";
  const total = candidates.reduce((a, c) => a + c.transaction.amount, 0);
  const who = first.person ?? first.transaction.note ?? "";
  return `"${who}…" trong ${first.transaction.category.name}, tổng ${vnd(total)}. Chuyển sang Mượn · nợ để Chi đúng hơn.`;
}

/** Câu giải thích đầu sheet. */
export function convertIntro(rows: readonly ConvertRow[]): string {
  const sel = selectedRows(rows);
  const names = new Set(sel.map((r) => r.person.trim().toLowerCase()));
  const who =
    names.size === 1
      ? `khoản cho mượn của "${sel[0]?.person.trim() ?? ""}"`
      : "các khoản cho mượn theo từng người";
  return `Giao dịch được chọn sẽ thôi tính là Chi và gộp vào ${who}. Số dư không đổi. Có Hoàn tác.`;
}

/* ------------------------------------------------------------------ */
/* Form thêm khoản                                                      */
/* ------------------------------------------------------------------ */

export interface LoanFormState {
  direction: LoanDirection;
  person: string;
  /** Số tiền đã tính từ bàn phím (0 = chưa nhập). */
  amount: number;
  occurredAt: string;
  /** `dd/mm/yyyy`, rỗng = không hẹn. */
  dueText: string;
  note: string;
}

export interface LoanFormIssues {
  person?: string;
  amount?: string;
  due?: string;
}

export function validateLoanForm(s: LoanFormState): LoanFormIssues {
  const issues: LoanFormIssues = {};
  if (s.person.trim() === "") issues.person = "Nhập tên người.";
  if (!(s.amount > 0)) issues.amount = "Nhập số tiền lớn hơn 0.";
  if (s.dueText.trim() !== "" && parseDmy(s.dueText) === null) {
    issues.due = "Hạn trả không hợp lệ (dd/mm/yyyy).";
  }
  return issues;
}

export function toLoanInput(s: LoanFormState): LoanInput {
  const note = s.note.trim();
  return {
    direction: s.direction,
    person: s.person.trim(),
    amount: s.amount,
    occurredAt: s.occurredAt,
    dueDate: s.dueText.trim() === "" ? null : parseDmy(s.dueText),
    note: note === "" ? null : note,
  };
}

/** Dòng "Số dư −X · không tính vào Chi" dưới số tiền. */
export function formEffectText(d: LoanDirection, amount: number): string {
  return d === "lend"
    ? `Số dư −${vnd(amount)} · không tính vào Chi`
    : `Số dư +${vnd(amount)} · không tính vào Thu`;
}

export interface PersonSuggestion {
  person: string;
  /** "Người mượn A · đang nợ 5.000.000". */
  label: string;
}

/**
 * Gợi ý người đã dùng: mỗi tên một lần (không phân biệt hoa/thường), người đang nợ
 * nhiều lên trước, lọc theo chữ đang gõ, bỏ tên trùng hẳn với chữ đã gõ. Tối đa 4.
 */
export function personSuggestions(
  loans: readonly LoanView[],
  typed: string,
  limit = 4,
): PersonSuggestion[] {
  const q = typed.trim().toLowerCase();
  const byKey = new Map<string, { person: string; open: number }>();
  for (const l of loans) {
    const key = l.person.trim().toLowerCase();
    if (key === "" || key === q) continue;
    if (q !== "" && !key.includes(q)) continue;
    const prev = byKey.get(key);
    byKey.set(key, {
      person: prev?.person ?? l.person.trim(),
      open: (prev?.open ?? 0) + l.outstanding,
    });
  }
  return [...byKey.values()]
    .sort((a, b) => b.open - a.open || a.person.localeCompare(b.person, "vi"))
    .slice(0, limit)
    .map((s) => ({
      person: s.person,
      label: s.open > 0 ? `${s.person} · đang nợ ${vnd(s.open)}` : s.person,
    }));
}
