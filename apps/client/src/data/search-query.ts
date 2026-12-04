import type {
  SearchQuery,
  SearchResult,
  TransactionListItem,
} from "@jars/core";

/**
 * Converts a `SearchQuery` to query-string parameters for `GET /api/search`.
 * Omits undefined/empty fields and sorts `categoryIds` deterministically.
 */
export function searchQueryToParams(q: SearchQuery): Record<string, string> {
  const params: Record<string, string> = {};
  if (q.text !== undefined && q.text !== "") {
    params.text = q.text;
  }
  if (q.type !== undefined) {
    params.type = q.type;
  }
  if (q.categoryIds !== undefined) {
    const sorted = q.categoryIds.filter((id) => id !== "").sort();
    if (sorted.length > 0) {
      params.cat = sorted.join(",");
    }
  }
  if (q.from !== undefined && q.from !== "") {
    params.from = q.from;
  }
  if (q.to !== undefined && q.to !== "") {
    params.to = q.to;
  }
  if (q.minAmount !== undefined) {
    params.min = String(q.minAmount);
  }
  if (q.maxAmount !== undefined) {
    params.max = String(q.maxAmount);
  }
  if (q.limit !== undefined) {
    params.limit = String(q.limit);
  }
  if (q.offset !== undefined) {
    params.offset = String(q.offset);
  }
  return params;
}

/**
 * Produces a stable cache-key string for `SearchQuery`.
 * Independent of property order and `categoryIds` order; ignores `offset` and `limit`.
 */
export function searchQueryKey(q: SearchQuery): string {
  const { offset: _offset, limit: _limit, ...rest } = q;
  const params = searchQueryToParams(rest);
  const sortedEntries = Object.keys(params)
    .sort()
    .map((key) => [key, params[key]] as const);
  return JSON.stringify(Object.fromEntries(sortedEntries));
}

export interface FlattenedSearchResult {
  items: TransactionListItem[];
  total: number;
  totals: { income: number; expense: number };
}

/** Flattens paginated `SearchResult` pages into a single item list + overall totals. */
export function flattenSearchPages(
  pages: readonly SearchResult[] | undefined,
): FlattenedSearchResult {
  if (!pages || pages.length === 0) {
    return { items: [], total: 0, totals: { income: 0, expense: 0 } };
  }
  const first = pages[0];
  return {
    items: pages.flatMap((page) => page.items),
    total: first ? first.total : 0,
    totals: first ? first.totals : { income: 0, expense: 0 },
  };
}
