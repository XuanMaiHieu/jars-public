import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { BILL_ACTION_LABELS, type BillAction } from "./jar-bill-status-logic";

type Props = {
  action: BillAction | undefined;
  billName: string;
  onAction: (action: BillAction) => void;
};

export function JarBillPrimaryAction({ action, billName, onAction }: Props) {
  const { palette } = useJarsUi();
  if (!action) return null;
  const accent =
    action === "mark" || action === "mark-more" || action === "unskip";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${BILL_ACTION_LABELS[action]} ${billName}`}
      onPress={() => onAction(action)}
      style={{
        minHeight: 36,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: palette.s2,
        justifyContent: "center",
      }}
    >
      <UiText size={12} weight={700} color={accent ? "acc" : "tx2"}>
        {BILL_ACTION_LABELS[action]}
      </UiText>
    </Pressable>
  );
}
