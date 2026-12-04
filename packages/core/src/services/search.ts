import { categories, transactions } from "@jars/db";
import { and, eq, gte, inArray, isNull, lt, lte } from "drizzle-orm";
import type { JarsDb } from "../db";
import { JarsError } from "../domain/errors";
import { searchQuerySchema } from "../search/schema";
import { matchesText, tokenizeSearch } from "../search/text";
import type { SearchQuery, SearchResult } from "../search/types";
import { addDays } from "../stats/period";
import { parseOrThrow, type ServiceContext } from "./context";

function validDay(day: string): boolean {
  const [year, month, date] = day.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const max =
    month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  return date >= 1 && date <= max;
}

export function createSearchService(db: JarsDb, _ctx: ServiceContext) {
  return {
    search(query: SearchQuery): SearchResult {
      const q = parseOrThrow(searchQuerySchema, query);
      if ((q.from && !validDay(q.from)) || (q.to && !validDay(q.to))) {
        throw new JarsError("VALIDATION", "Invalid calendar date");
      }
      if (q.from && q.to && q.from > q.to)
        throw new JarsError("VALIDATION", "from must not be after to");
      if (
        q.minAmount !== undefined &&
        q.maxAmount !== undefined &&
        q.minAmount > q.maxAmount
      ) {
        throw new JarsError(
          "VALIDATION",
          "minAmount must not exceed maxAmount",
        );
      }

      const filters = [isNull(transactions.deletedAt)];
      if (q.type) filters.push(eq(categories.type, q.type));
      if (q.categoryIds?.length)
        filters.push(inArray(transactions.categoryId, q.categoryIds));
      if (q.from)
        filters.push(gte(transactions.occurredAt, `${q.from}T00:00:00+07:00`));
      if (q.to)
        filters.push(
          lt(transactions.occurredAt, `${addDays(q.to, 1)}T00:00:00+07:00`),
        );
      if (q.minAmount !== undefined)
        filters.push(gte(transactions.amount, q.minAmount));
      if (q.maxAmount !== undefined)
        filters.push(lte(transactions.amount, q.maxAmount));

      const tokens = tokenizeSearch(q.text ?? "");
      const matched = db
        .select({
          id: transactions.id,
          occurredAt: transactions.occurredAt,
          categoryId: transactions.categoryId,
          amount: transactions.amount,
          note: transactions.note,
          updatedAt: transactions.updatedAt,
          deletedAt: transactions.deletedAt,
          origin: transactions.origin,
          categoryName: categories.name,
          categoryType: categories.type,
          categoryIcon: categories.icon,
          categoryColor: categories.color,
        })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .where(and(...filters))
        .all()
        .filter((row) =>
          matchesText(
            {
              note: row.note,
              amount: row.amount,
              categoryName: row.categoryName,
            },
            tokens,
          ),
        )
        .sort(
          (a, b) =>
            (a.occurredAt < b.occurredAt
              ? 1
              : a.occurredAt > b.occurredAt
                ? -1
                : 0) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
        );

      let income = 0;
      let expense = 0;
      const items = matched.map(
        ({
          categoryName,
          categoryType,
          categoryIcon,
          categoryColor,
          ...row
        }) => {
          if (categoryType === "income") income += row.amount;
          else expense += row.amount;
          return {
            ...row,
            category: {
              name: categoryName,
              type: categoryType,
              icon: categoryIcon,
              color: categoryColor,
            },
          };
        },
      );
      const total = items.length;
      const offset = q.offset ?? 0;
      const limit = q.limit ?? 50;
      const page = items.slice(offset, offset + limit);
      return {
        items: page,
        total,
        totals: { income, expense },
        hasMore: offset + page.length < total,
      };
    },
  };
}

export type SearchService = ReturnType<typeof createSearchService>;
