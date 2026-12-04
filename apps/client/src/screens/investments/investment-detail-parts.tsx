import {
  formatQtyMilli,
  INVESTMENT_ENTRY_KIND_LABEL,
  type InvestmentDetail,
  mulDivRound,
  priceUnitMilli,
  toVnIso,
} from "@jars/core";
import {
  EmptyState,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { heroJarAmountSize, tint } from "../jars/jar-shared";
import {
  dm,
  dmy,
  formatPnlPercent,
  formatSilverPieceOrLuong,
  isSilverProduct,
  priceUnitLabel,
  signedVnd,
  vnd,
} from "./investments-logic";

function toVnDay(iso: string): string {
  return toVnIso(iso).slice(0, 10);
}

function StatCell({
  label,
  value,
  valueColor = "tx",
}: {
  label: string;
  value: string;
  valueColor?: "tx" | "tx3" | "inc" | "exp";
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: palette.s2,
        gap: 2,
      }}
    >
      <UiText size={11} weight={700} color="tx3" numberOfLines={1}>
        {label}
      </UiText>
      <UiText size={15} weight={700} color={valueColor} numberOfLines={1}>
        {value}
      </UiText>
    </View>
  );
}

export function InvestmentDetailSummaryCard({
  detail: d,
}: {
  detail: InvestmentDetail;
}) {
  const { palette } = useJarsUi();
  const valueStr = vnd(d.value);
  const amountSize = heroJarAmountSize(valueStr, 32);

  return (
    <View
      style={{
        padding: 16,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 12,
      }}
    >
      <View style={{ gap: 2 }}>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
        >
          {`Giá trị hôm nay · ${
            isSilverProduct(d.product)
              ? formatSilverPieceOrLuong(d.product, d.heldMilli)
              : formatQtyMilli(d.heldMilli, d.asset)
          }`}
        </UiText>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "baseline",
            gap: 4,
          }}
        >
          <UiText
            size={amountSize}
            lineHeight={Math.round(amountSize * 1.2)}
            weight={700}
          >
            {valueStr}
          </UiText>
          <UiText size={16} weight={700} color="tx3">
            ₫
          </UiText>
        </View>

        {d.noPrice ? (
          <UiText size={13} weight={700} color="tx3">
            Chưa có giá · đang tính theo vốn {vnd(d.cost)}
          </UiText>
        ) : d.unrealizedPnl !== null ? (
          <UiText
            size={14}
            weight={700}
            color={d.unrealizedPnl >= 0 ? "inc" : "exp"}
          >
            {`${signedVnd(d.unrealizedPnl)}${
              d.unrealizedPct !== null
                ? ` (${formatPnlPercent(d.unrealizedPct)})`
                : ""
            } so với vốn ${vnd(d.cost)}`}
          </UiText>
        ) : null}

        {d.price?.stale ? (
          <UiText size={12} weight={700} color="warn">
            {`Giá ngày ${dm(d.price.date)}`}
          </UiText>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <StatCell
            label={`Vốn TB / ${priceUnitLabel(d.asset)}`}
            value={
              (d.asset === "silver" ? d.avgCostPerUnit : d.avgCostPerChi) !==
              null
                ? vnd(
                    (d.asset === "silver"
                      ? d.avgCostPerUnit
                      : d.avgCostPerChi) as number,
                  )
                : "—"
            }
          />
          <StatCell
            label="Hôm nay so với hôm qua"
            value={
              d.todayChange !== null
                ? d.todayChange === 0
                  ? "±0"
                  : signedVnd(d.todayChange)
                : "—"
            }
            valueColor={
              d.todayChange === null || d.todayChange === 0
                ? "tx3"
                : d.todayChange > 0
                  ? "inc"
                  : "exp"
            }
          />
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <StatCell
            label="Mua vào (tiệm trả)"
            value={d.price ? vnd(d.price.buy) : "Chưa có giá"}
            valueColor={d.price ? "tx" : "tx3"}
          />
          <StatCell
            label={
              d.price
                ? `Bán ra · chênh ${vnd(d.price.sell - d.price.buy)}`
                : "Bán ra"
            }
            value={d.price ? vnd(d.price.sell) : "Chưa có giá"}
            valueColor={d.price ? "tx" : "tx3"}
          />
        </View>
      </View>
    </View>
  );
}

export function InvestmentDetailHistorySection({
  detail: d,
  onEditEntry,
}: {
  detail: InvestmentDetail;
  onEditEntry: (mode: "mua" | "ban", entryId: string) => void;
}) {
  const { palette } = useJarsUi();

  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 6,
          paddingHorizontal: 2,
        }}
      >
        <UiText
          size={13}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
        >
          {`Lịch sử · ${d.entries.length} lần`}
        </UiText>
        <UiText size={12} weight={700} color="tx3">
          Bấm để sửa / xoá
        </UiText>
      </View>

      {d.entries.length === 0 ? (
        <EmptyState
          icon="receipt_long"
          title="Chưa có lần mua/bán nào"
          description="Bấm Mua thêm để ghi lần giao dịch đầu tiên cho vị thế này."
        />
      ) : (
        d.entries.map((entry) => {
          const isBuy = entry.kind === "buy";
          const unitPrice = mulDivRound(
            entry.amount,
            priceUnitMilli(d.asset),
            Math.max(1, entry.qtyMilli),
          );
          const qtyText = isSilverProduct(d.product)
            ? formatSilverPieceOrLuong(d.product, entry.qtyMilli)
            : formatQtyMilli(entry.qtyMilli, "gold");
          const label = `${INVESTMENT_ENTRY_KIND_LABEL[entry.kind]} ${qtyText}`;
          const day = dmy(toVnDay(entry.occurredAt));
          return (
            <Pressable
              key={entry.id}
              accessibilityRole="button"
              accessibilityLabel={`${label} ngày ${day}, ${vnd(entry.amount)} đồng`}
              onPress={() => onEditEntry(isBuy ? "mua" : "ban", entry.id)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 12,
                paddingHorizontal: 14,
                borderRadius: 16,
                backgroundColor: pressed ? palette.s2 : palette.s1,
                borderWidth: 1,
                borderColor: palette.bd,
              })}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: tint(
                    isBuy ? palette.acc : palette.inc,
                    0.16,
                  ),
                }}
              >
                <UiIcon
                  name={isBuy ? "add" : "remove"}
                  size={20}
                  color={isBuy ? "acc" : "inc"}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <UiText size={14} weight={700} numberOfLines={1}>
                  {label}
                </UiText>
                <UiText size={12} color="tx3" numberOfLines={1}>
                  {`${day} · ${vnd(unitPrice)}/${priceUnitLabel(d.asset)}${
                    entry.note ? ` · ${entry.note}` : ""
                  }`}
                </UiText>
              </View>
              <UiText size={15} weight={700} color={isBuy ? "tx" : "inc"}>
                {vnd(entry.amount)}
              </UiText>
            </Pressable>
          );
        })
      )}
    </>
  );
}

export function InvestmentDetailActionBar({
  padX,
  bottomInset,
  canSell,
  onBuyMore,
  onSell,
}: {
  padX: number;
  bottomInset: number;
  canSell: boolean;
  onBuyMore: () => void;
  onSell: () => void;
}) {
  const { palette } = useJarsUi();

  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        paddingHorizontal: padX,
        paddingTop: 10,
        paddingBottom: Math.max(16, bottomInset),
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        backgroundColor: palette.bg,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mua thêm"
        onPress={onBuyMore}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 48,
          borderRadius: 14,
          backgroundColor: palette.acc,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          opacity: pressed ? 0.88 : 1,
        })}
      >
        <UiIcon name="add" size={20} color="accTx" />
        <UiText size={15} weight={700} color="accTx">
          Mua thêm
        </UiText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Bán"
        accessibilityState={{ disabled: !canSell }}
        disabled={!canSell}
        onPress={onSell}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 48,
          borderRadius: 14,
          backgroundColor: pressed ? palette.s2 : palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          opacity: canSell ? 1 : 0.45,
        })}
      >
        <UiIcon name="remove" size={20} color="tx" />
        <UiText size={15} weight={700}>
          Bán
        </UiText>
      </Pressable>
    </View>
  );
}
