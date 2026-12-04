import { z } from "zod";
import { normalizeCategoryName } from "./category-name";
import { amountSchema, monthSchema, uuidSchema } from "./schemas";

export const JAR_BILL_NAME_MAX_LENGTH = 40;

const billNameSchema = z
  .string()
  .transform(normalizeCategoryName)
  .pipe(z.string().min(1).max(JAR_BILL_NAME_MAX_LENGTH));
const dueDaySchema = z.number().int().min(1).max(31);

/** `saveJarBill` without id = create (PRD-07 §3.1). */
export const jarBillInputSchema = z
  .object({
    jarId: uuidSchema,
    name: billNameSchema,
    amount: amountSchema,
    dueDay: dueDaySchema,
    categoryId: uuidSchema.nullish().transform((v) => v ?? null),
    startMonth: monthSchema,
    endMonth: monthSchema.nullish().transform((v) => v ?? null),
    sortOrder: z.number().int().min(0).optional(),
  })
  .refine((b) => b.endMonth === null || b.endMonth >= b.startMonth, {
    message: "Tháng kết thúc phải từ tháng bắt đầu trở đi",
  });

/** `updateJarBill`: every field optional; month order checked on the merged row. */
export const jarBillPatchSchema = z.object({
  name: billNameSchema.optional(),
  amount: amountSchema.optional(),
  dueDay: dueDaySchema.optional(),
  categoryId: uuidSchema.nullish(),
  startMonth: monthSchema.optional(),
  endMonth: monthSchema.nullish(),
  sortOrder: z.number().int().min(0).optional(),
});

/** `markBillPaid` (PRD-07 §3.2): month = the transaction's or the one before. */
export const billPaidInputSchema = z.object({
  billId: uuidSchema,
  month: monthSchema,
  transactionId: uuidSchema,
  /** `true` để chuyển giao dịch đang gắn khoản khác sang khoản này sau khi người dùng xác nhận. */
  force: z.boolean().optional(),
});

/** `skipBill` (PRD-07 §3.2). */
export const billSkipInputSchema = z.object({
  billId: uuidSchema,
  month: monthSchema,
});

/** `skipGoalCycle` / `unskipGoalCycle` (PRD-08 §2.4): cycle index k ≥ 0 of the current schedule. */
export const goalCycleSkipInputSchema = z.object({
  jarId: uuidSchema,
  cycleIndex: z.number().int().min(0),
});

export type JarBillInput = z.input<typeof jarBillInputSchema>;
export type JarBillPatch = z.input<typeof jarBillPatchSchema>;
export type BillPaidInput = z.input<typeof billPaidInputSchema>;
export type BillSkipInput = z.input<typeof billSkipInputSchema>;
export type GoalCycleSkipInput = z.input<typeof goalCycleSkipInputSchema>;
