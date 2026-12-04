import {
  type Category,
  NOTE_MAX_LENGTH,
  parseVndInput,
  type Transaction,
  type TransactionInput,
} from "@jars/core";

export type TxType = "expense" | "income";

/** Số danh mục hiện ngay trên lưới (còn lại nằm trong "Tất cả"). */
export const GRID_CATEGORY_COUNT = 8;

export interface FormState {
  type: TxType;
  /** Chuỗi chữ số thô từ bàn phím số ("0" = rỗng). */
  digits: string;
  categoryId: string | null;
  /** ISO 8601 theo giờ VN (+07:00). */
  occurredAt: string;
  note: string;
}

export interface FormErrors {
  amount?: string;
  category?: string;
  note?: string;
}

type CategoryLite = Pick<Category, "id" | "type">;

export function initialFormState(nowVnIso: string): FormState {
  return {
    type: "expense",
    digits: "0",
    categoryId: null,
    occurredAt: nowVnIso,
    note: "",
  };
}

/** Điền sẵn từ giao dịch có sẵn; `type` lấy từ danh mục của nó (kể cả đã xoá). */
export function formStateFromTransaction(
  tx: Pick<Transaction, "amount" | "categoryId" | "occurredAt" | "note">,
  type: TxType,
  toVnIso: (iso: string) => string,
): FormState {
  return {
    type,
    digits: String(tx.amount),
    categoryId: tx.categoryId,
    occurredAt: toVnIso(tx.occurredAt),
    note: tx.note ?? "",
  };
}

/** Đổi Chi/Thu: bỏ danh mục đã chọn nếu khác loại mới (hoặc không còn tồn tại). */
export function switchType(
  state: FormState,
  type: TxType,
  categories: readonly CategoryLite[],
): FormState {
  if (state.type === type) return state;
  const current = categories.find((c) => c.id === state.categoryId);
  const keep = current !== undefined && current.type === type;
  return { ...state, type, categoryId: keep ? state.categoryId : null };
}

/** Danh mục còn sống của một loại, theo thứ tự sắp xếp. */
export function categoriesOfType<
  T extends Pick<Category, "type" | "sortOrder">,
>(categories: readonly T[], type: TxType): T[] {
  return categories
    .filter((c) => c.type === type)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Tối đa `limit` danh mục cho lưới. Nếu danh mục đang chọn nằm ngoài top thì
 * nó thay ô cuối để người dùng luôn thấy lựa chọn của mình.
 */
export function gridCategories<T extends { id: string }>(
  ofType: readonly T[],
  selectedId: string | null,
  limit: number = GRID_CATEGORY_COUNT,
): T[] {
  const top = ofType.slice(0, limit);
  if (selectedId === null || top.some((c) => c.id === selectedId)) return top;
  const selected = ofType.find((c) => c.id === selectedId);
  if (!selected) return top;
  return [...top.slice(0, Math.max(0, limit - 1)), selected];
}

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/** Lọc theo tên, không phân biệt hoa thường và dấu tiếng Việt. */
export function filterByName<T extends { name: string }>(
  items: readonly T[],
  query: string,
): T[] {
  const q = fold(query);
  if (q === "") return [...items];
  return items.filter((c) => fold(c.name).includes(q));
}

export function validateForm(state: FormState): FormErrors {
  const errors: FormErrors = {};
  const amount = parseVndInput(state.digits);
  if (amount === null || amount <= 0) {
    errors.amount = "Nhập số tiền lớn hơn 0.";
  }
  if (state.categoryId === null) {
    errors.category = "Chọn danh mục.";
  }
  if (state.note.trim().length > NOTE_MAX_LENGTH) {
    errors.note = `Ghi chú tối đa ${NOTE_MAX_LENGTH} ký tự.`;
  }
  return errors;
}

export function hasErrors(errors: FormErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Payload lưu; trả null nếu form chưa hợp lệ. */
export function toTransactionInput(state: FormState): TransactionInput | null {
  if (hasErrors(validateForm(state))) return null;
  const amount = parseVndInput(state.digits);
  if (amount === null || state.categoryId === null) return null;
  const note = state.note.trim();
  return {
    occurredAt: state.occurredAt,
    categoryId: state.categoryId,
    amount,
    note: note === "" ? null : note,
  };
}
