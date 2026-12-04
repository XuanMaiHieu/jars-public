import categoryStyleJson from "../assets/category-style.json";

export interface CategoryStyle {
  name: string;
  type: "income" | "expense";
  /** Material Symbols snake_case. */
  icon: string;
  /** Hex nền icon. */
  color: string;
  sortOrder: number;
}

export const categoryStyle: {
  glyphColor: string;
  categories: readonly CategoryStyle[];
} = {
  glyphColor: categoryStyleJson.glyphColor,
  categories: categoryStyleJson.categories as CategoryStyle[],
};
