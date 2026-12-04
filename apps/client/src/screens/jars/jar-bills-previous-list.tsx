import type { JarBillItemView } from "@jars/core";
import { JarBillPreviousCard } from "./jar-bill-previous-card";

type Props = {
  items: readonly JarBillItemView[];
  onMark: (item: JarBillItemView) => void;
};

export function JarBillsPreviousList({ items, onMark }: Props) {
  return items.map((item) => (
    <JarBillPreviousCard
      key={`prev:${item.bill.id}:${item.month}`}
      item={item}
      onMark={() => onMark(item)}
    />
  ));
}
