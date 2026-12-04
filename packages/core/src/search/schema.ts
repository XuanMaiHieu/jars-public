import { z } from "zod";
import { categoryTypeSchema, uuidSchema } from "../domain/schemas";

export const SEARCH_DEFAULT_LIMIT = 50;
export const SEARCH_MAX_LIMIT = 200;
export const SEARCH_TEXT_MAX_LENGTH = 100;

const daySchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);
const moneySchema = z.number().int().min(0);

/** Kiểm tra `SearchQuery` (PRD-03 §3.1). Ngày sai lịch (30/02) do service bắt. */
export const searchQuerySchema = z
  .object({
    text: z.string().max(SEARCH_TEXT_MAX_LENGTH).optional(),
    type: categoryTypeSchema.optional(),
    categoryIds: z.array(uuidSchema).max(100).optional(),
    from: daySchema.optional(),
    to: daySchema.optional(),
    minAmount: moneySchema.optional(),
    maxAmount: moneySchema.optional(),
    limit: z.number().int().min(1).max(SEARCH_MAX_LIMIT).optional(),
    offset: z.number().int().min(0).optional(),
  })
  .strict();
