import { Button } from "@jars/ui/components";
import { View } from "react-native";
import { BILL_ACTION_LABELS } from "./jar-bill-status-logic";

/** Hàng nút chân trang: Bỏ qua tháng này + Đánh dấu đã chi / Chuyển sang khoản. */
export function JarBillMarkFooter({
  canSkip,
  skipPending,
  marking,
  hasCandidate,
  buttonLabel,
  onSkip,
  onSubmit,
}: {
  canSkip: boolean;
  skipPending: boolean;
  marking: boolean;
  hasCandidate: boolean;
  buttonLabel: string | undefined;
  onSkip: () => void;
  onSubmit: () => void;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {canSkip ? (
        <Button
          label={BILL_ACTION_LABELS.skip}
          variant="secondary"
          loading={skipPending}
          onPress={onSkip}
        />
      ) : null}
      <Button
        label={buttonLabel ?? BILL_ACTION_LABELS.mark}
        disabled={!hasCandidate}
        loading={marking}
        onPress={onSubmit}
        style={{ flex: 1 }}
      />
    </View>
  );
}
