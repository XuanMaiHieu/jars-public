import type { Category, JarDetail } from "@jars/core";
import { JarBillsOverlays } from "./jar-bills-overlays";
import { JarBillsPreviousList } from "./jar-bills-previous-list";
import type { useJarBillsSection } from "./use-jar-bills-section";

type Props = {
  d: JarDetail;
  expenseCategories: readonly Category[];
  state: ReturnType<typeof useJarBillsSection>;
};

export function JarBillsSupplement({ d, expenseCategories, state: s }: Props) {
  const common = {
    d,
    desktop: s.desktop,
    currentMonth: s.currentMonth,
    formTarget: s.formTarget,
    markTarget: s.markTarget,
    expenseCategories,
    onCloseForm: s.closeForm,
    onCloseMark: s.closeMark,
  };
  return (
    <>
      <JarBillsOverlays mode="panel" {...common} />
      <JarBillsPreviousList
        items={s.summary?.previousItems ?? []}
        onMark={s.markPrevious}
      />
      <JarBillsOverlays mode="sheets" {...common} />
    </>
  );
}
