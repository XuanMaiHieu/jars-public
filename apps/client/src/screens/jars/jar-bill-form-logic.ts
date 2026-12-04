import {
  JAR_BILL_NAME_MAX_LENGTH,
  type JarBill,
  type JarBillInput,
  type JarBillPatch,
  jarBillInputSchema,
  jarBillPatchSchema,
  normalizeCategoryName,
  parseVndInput,
} from "@jars/core";
import { vnd } from "./jar-shared";

export interface BillFormState {
  name: string;
  amount: string;
  dueDay: string;
  categoryId: string | null;
  endMonth: string;
}

export type BillFormResult =
  | { ok: true; input: JarBillInput | JarBillPatch }
  | { ok: false; error: string };

export const BILL_FORM_COPY = {
  nameLabel: "Tên",
  namePlaceholder: "Ví dụ: Internet",
  amountLabel: "Số tiền (₫)",
  dueDayLabel: "Ngày chi",
  dueDayPlaceholder: "1–31",
  categoryLabel: "Danh mục (để gợi ý khớp)",
  noCategory: "Không chọn",
  endMonthLabel: "Tháng kết thúc (tuỳ chọn)",
  endMonthPlaceholder: "YYYY-MM · để trống nếu lặp mãi",
  createdToast: "Đã thêm khoản cố định",
  savedToast: "Đã lưu khoản cố định",
} as const;

export function billFormLabels(editing: boolean): {
  title: string;
  save: string;
  delete: string;
  dueDayHint: string;
} {
  return {
    title: editing ? "Sửa khoản cố định" : "Thêm khoản cố định",
    save: editing ? "Lưu" : "Thêm khoản",
    delete: "Xoá khoản",
    dueDayHint: "Tháng ngắn hơn thì là ngày cuối tháng.",
  };
}

export function billDeleteDialogCopy(name: string): {
  title: string;
  description: string;
  confirmLabel: string;
  deletedToast: string;
} {
  return {
    title: `Xoá khoản “${name}”?`,
    description:
      "Khoản sẽ ngừng giữ tiền từ tháng này. Các giao dịch đã ghi vẫn giữ nguyên.",
    confirmLabel: "Xoá khoản",
    deletedToast: `Đã xoá khoản “${name}”`,
  };
}

export function billFormInitial(bill?: JarBill): BillFormState {
  return {
    name: bill?.name ?? "",
    amount: bill ? vnd(bill.amount) : "",
    dueDay: bill ? String(bill.dueDay) : "",
    categoryId: bill?.categoryId ?? null,
    endMonth: bill?.endMonth ?? "",
  };
}

export function validateBillForm(
  state: BillFormState,
  context: { jarId: string; startMonth: string; original?: JarBill },
): BillFormResult {
  const name = normalizeCategoryName(state.name);
  if (!name) return { ok: false, error: "Nhập tên khoản cố định." };
  if (name.length > JAR_BILL_NAME_MAX_LENGTH)
    return {
      ok: false,
      error: `Tên tối đa ${JAR_BILL_NAME_MAX_LENGTH} ký tự.`,
    };
  const amount = parseVndInput(state.amount);
  if (amount === null || amount <= 0)
    return { ok: false, error: "Nhập số tiền lớn hơn 0." };
  if (!/^\d+$/.test(state.dueDay.trim()))
    return { ok: false, error: "Ngày chi phải từ 1 đến 31." };
  const dueDay = Number(state.dueDay.trim());
  if (dueDay < 1 || dueDay > 31)
    return { ok: false, error: "Ngày chi phải từ 1 đến 31." };
  const endMonth = state.endMonth.trim() || null;
  if (endMonth !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth))
    return { ok: false, error: "Tháng kết thúc không hợp lệ." };
  if (endMonth !== null && endMonth < context.startMonth)
    return { ok: false, error: "Tháng kết thúc phải từ tháng bắt đầu trở đi." };
  const fields = {
    name,
    amount,
    dueDay,
    categoryId: state.categoryId,
    endMonth,
  };
  if (context.original) {
    const patch = jarBillPatchSchema.safeParse(fields);
    return patch.success
      ? { ok: true, input: patch.data }
      : { ok: false, error: billSchemaError(patch.error.issues[0]?.path[0]) };
  }
  const input = jarBillInputSchema.safeParse({
    ...fields,
    jarId: context.jarId,
    startMonth: context.startMonth,
  });
  return input.success
    ? { ok: true, input: input.data }
    : { ok: false, error: billSchemaError(input.error.issues[0]?.path[0]) };
}

function billSchemaError(field: PropertyKey | undefined): string {
  switch (field) {
    case "name":
      return "Tên khoản cố định không hợp lệ.";
    case "amount":
      return "Số tiền phải là số nguyên VND lớn hơn 0.";
    case "dueDay":
      return "Ngày chi phải từ 1 đến 31.";
    case "categoryId":
      return "Danh mục chi không hợp lệ.";
    case "endMonth":
      return "Tháng kết thúc không hợp lệ.";
    case "startMonth":
      return "Tháng bắt đầu không hợp lệ.";
    case "jarId":
      return "Hũ chứa khoản không hợp lệ.";
    default:
      return "Trường khoản cố định không hợp lệ.";
  }
}

export function billAmountChangeWarning(
  bill: JarBill,
  paidAmount: number,
  newAmount: number,
  month: string,
): string | null {
  if (paidAmount <= 0 || newAmount === bill.amount) return null;
  const result =
    paidAmount < newAmount
      ? `Chi thiếu ${vnd(newAmount - paidAmount)}`
      : paidAmount > newAmount
        ? `Chi dư ${vnd(paidAmount - newAmount)}`
        : "Đã chi";
  return `Áp dụng ngay cả tháng ${Number(month.slice(5))}: đã chi ${vnd(paidAmount)} → tháng này thành ${result}`;
}
