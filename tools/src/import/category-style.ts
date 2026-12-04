import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { normalizeCategoryName } from "@jars/core";
import { z } from "zod";

const styleSchema = z.object({
  categories: z.array(
    z.object({
      name: z.string().min(1),
      type: z.enum(["income", "expense"]),
      icon: z.string(),
      color: z.string(),
      sortOrder: z.number().int().min(0),
    }),
  ),
});

export type CategoryStyle = z.output<typeof styleSchema>["categories"][number];

export const DEFAULT_STYLE_PATH = fileURLToPath(
  new URL("../../../packages/ui/assets/category-style.json", import.meta.url),
);

/** Style map keyed by exact (NFC-normalized, trimmed) category name. */
export function loadCategoryStyles(
  path: string = DEFAULT_STYLE_PATH,
): Map<string, CategoryStyle> {
  const parsed = styleSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  const map = new Map<string, CategoryStyle>();
  for (const c of parsed.categories) {
    map.set(normalizeCategoryName(c.name), c);
  }
  return map;
}
