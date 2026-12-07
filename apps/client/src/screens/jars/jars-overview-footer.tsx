import type { Category, JarView, UncategorizedSpend } from "@jars/core";
import { UiText } from "@jars/ui/components";
import { useMemo } from "react";
import { ClosedGoalsSection } from "./closed-goals-section";
import { UncategorizedSpendCard } from "./jar-parts";
import { vnd } from "./jar-shared";

interface JarsOverviewFooterProps {
  topJars: readonly JarView[];
  closedGoals: readonly JarView[];
  selectedJarId: string | null;
  uncat: UncategorizedSpend | undefined;
  uncatDetail: string;
  catMap: ReadonlyMap<string, Category>;
  balance: number | null | undefined;
  onSelectJar: (id: string) => void;
  onAssignCat: (cat: Category) => void;
  onOpenCategories: () => void;
}

/** Khối cuối Tab Hũ: mục tiêu đã đóng, chi chưa gắn hũ và ghi chú bất biến. */
export function JarsOverviewFooter({
  topJars,
  closedGoals,
  selectedJarId,
  uncat,
  uncatDetail,
  catMap,
  balance,
  onSelectJar,
  onAssignCat,
  onOpenCategories,
}: JarsOverviewFooterProps) {
  const parentNamesById = useMemo(
    () => new Map(topJars.map((j) => [j.id, j.name])),
    [topJars],
  );

  return (
    <>
      <ClosedGoalsSection
        goals={closedGoals}
        selectedId={selectedJarId}
        parentNamesById={parentNamesById}
        onSelect={onSelectJar}
      />

      {uncat && uncat.count > 0 ? (
        <UncategorizedSpendCard
          amount={uncat.amount}
          count={uncat.count}
          detail={uncatDetail}
          onPress={() => {
            const firstCid = uncat.categories[0]?.categoryId;
            const cat = firstCid ? (catMap.get(firstCid) ?? null) : null;
            if (cat) onAssignCat(cat);
            else onOpenCategories();
          }}
        />
      ) : null}

      {balance !== null && balance !== undefined ? (
        <UiText size={10} color="tx3" style={{ paddingHorizontal: 4 }}>
          {`Các hũ + Chưa chia = Số dư ${vnd(balance)}. Dư cuối tháng tự giữ lại trong hũ.`}
        </UiText>
      ) : null}
    </>
  );
}
