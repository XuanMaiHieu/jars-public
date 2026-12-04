import type { Category } from "@jars/core";
import { UiText } from "@jars/ui/components";
import { View } from "react-native";
import { CategoryChoiceChip } from "./jar-bill-category-chip";
import { BILL_FORM_COPY } from "./jar-bill-form-logic";

/** Nhóm chip chọn danh mục chi cho khoản cố định. */
export function JarBillCategoryField({
  categoryId,
  expenseCategories,
  onChange,
}: {
  categoryId: string | null;
  expenseCategories: readonly Category[];
  onChange: (next: string | null) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <UiText size={13} weight={700} color="tx2">
        {BILL_FORM_COPY.categoryLabel}
      </UiText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <CategoryChoiceChip
          label={BILL_FORM_COPY.noCategory}
          selected={categoryId === null}
          onPress={() => onChange(null)}
        />
        {expenseCategories.map((c) => (
          <CategoryChoiceChip
            key={c.id}
            label={c.name}
            selected={categoryId === c.id}
            onPress={() => onChange(c.id)}
          />
        ))}
      </View>
    </View>
  );
}
