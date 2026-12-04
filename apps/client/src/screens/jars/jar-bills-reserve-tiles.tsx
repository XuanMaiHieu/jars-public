import type { JarBillsView } from "@jars/core";
import { View } from "react-native";
import { billsSummaryDisplay } from "./jar-bills-summary-logic";
import { vnd } from "./jar-shared";
import { JarSummaryTile } from "./jar-summary-tile";

/** Hàng ô tóm tắt "Đang giữ / Còn tiêu được" (và "Còn trong hũ" nếu truyền `balance`). */
export function JarBillsReserveTiles({
  bills,
  balance,
}: {
  bills: JarBillsView | null | undefined;
  balance?: number | undefined;
}) {
  if (!bills) return null;
  const summary = billsSummaryDisplay(bills);
  if (summary.currentItems.length === 0) return null;

  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {balance !== undefined ? (
        <JarSummaryTile label={summary.balanceLabel} value={vnd(balance)} />
      ) : null}
      <JarSummaryTile
        label={summary.reservedLabel}
        value={summary.reservedValue}
      />
      <JarSummaryTile
        label={summary.availableLabel}
        value={summary.availableValue}
        tone={summary.availableNegative ? "warn" : "ok"}
      />
    </View>
  );
}
