import {
  INVESTMENT_PRODUCT_LABEL,
  type InvestmentAsset,
  type InvestmentProduct,
  type InvestmentProvider,
} from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { tint } from "../jars/jar-shared";
import type { PriceBoardModel } from "./investment-price-board-logic";
import type { SilverPriceBoardModel } from "./investment-silver-board-logic";
import { AssetBoardTabs } from "./investments-silver-board";
import { SilverPriceBoardDesktopBody } from "./investments-silver-board-desktop";

function PriceBoardLegend() {
  const { palette } = useJarsUi();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 3,
            backgroundColor: tint(palette.acc, 0.22),
            borderWidth: 1,
            borderColor: palette.acc,
          }}
        />
        <UiText size={11} weight={700} color="tx2">
          mua rẻ nhất
        </UiText>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 3,
              backgroundColor: tint(palette.inc, 0.18),
              borderWidth: 1,
              borderColor: palette.inc,
            }}
          />
          <UiText size={11} weight={700} color="tx2">
            bán được cao nhất
          </UiText>
        </View>
      </View>
    </View>
  );
}

/** Thẻ "Giá vàng hôm nay" trên desktop (`V2DesktopDauTu.dc.html`). */
export function GoldPriceBoardDesktopCard({
  board,
  silverBoard,
  asset,
  onChangeAsset,
  onSelectCell,
}: {
  board: PriceBoardModel;
  silverBoard: SilverPriceBoardModel;
  asset: InvestmentAsset;
  onChangeAsset: (a: InvestmentAsset) => void;
  onSelectCell: (
    mode: "mua" | "ban",
    product: InvestmentProduct,
    provider: InvestmentProvider,
  ) => void;
}) {
  const { palette } = useJarsUi();
  const isSilver = asset === "silver";

  return (
    <View
      accessibilityLabel={isSilver ? "Giá bạc hôm nay" : "Giá vàng hôm nay"}
      style={{
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 10,
          paddingVertical: 14,
          paddingHorizontal: 18,
        }}
      >
        <UiIcon name="sell" size={20} color={isSilver ? "silver" : "gold"} />
        <UiText size={15} weight={700}>
          {isSilver ? "Giá bạc hôm nay" : "Giá vàng hôm nay"}
        </UiText>
        <AssetBoardTabs asset={asset} onChange={onChangeAsset} />
        <UiText size={12} weight={700} color="tx3" style={{ flex: 1 }}>
          {isSilver
            ? "đồng/lượng · ▲▼ so với giá chốt hôm qua · bấm một ô để ghi mua/bán"
            : "đồng/chỉ · ▲▼ so với giá chốt hôm qua · bấm một ô để ghi mua/bán ở tiệm đó"}
        </UiText>
        <PriceBoardLegend />
      </View>

      {isSilver ? (
        <SilverPriceBoardDesktopBody
          board={silverBoard}
          onSelectCell={onSelectCell}
        />
      ) : board.empty ? (
        <View
          style={{
            paddingVertical: 18,
            paddingHorizontal: 18,
            borderTopWidth: 1,
            borderTopColor: palette.bd,
            alignItems: "center",
          }}
        >
          <UiText size={13} weight={700} color="tx3">
            {board.emptyMessage}
          </UiText>
        </View>
      ) : (
        <View accessibilityLabel="Bảng giá vàng">
          <View
            style={{
              flexDirection: "row",
              gap: 12,
              paddingVertical: 8,
              paddingHorizontal: 18,
              borderTopWidth: 1,
              borderTopColor: palette.bd,
              backgroundColor: palette.s2,
            }}
          >
            <UiText
              size={12}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.4}
              style={{ flex: 1.4, minWidth: 160 }}
            >
              Tiệm
            </UiText>
            <UiText
              size={12}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.4}
              align="right"
              style={{ flex: 1, paddingRight: 10 }}
            >
              Nhẫn · mua vào
            </UiText>
            <UiText
              size={12}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.4}
              align="right"
              style={{ flex: 1, paddingRight: 10 }}
            >
              Nhẫn · bán ra
            </UiText>
            <UiText
              size={12}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.4}
              align="right"
              style={{ flex: 1, paddingRight: 10 }}
            >
              SJC · mua vào
            </UiText>
            <UiText
              size={12}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.4}
              align="right"
              style={{ flex: 1, paddingRight: 10 }}
            >
              SJC · bán ra
            </UiText>
            <UiText
              size={12}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.4}
              align="right"
              style={{ width: 90 }}
            >
              Cập nhật
            </UiText>
          </View>

          {board.desktopRows.map((row) => (
            <View
              key={row.provider}
              style={{
                flexDirection: "row",
                gap: 12,
                alignItems: "center",
                minHeight: 56,
                paddingVertical: 6,
                paddingHorizontal: 18,
                borderTopWidth: 1,
                borderTopColor: palette.bd,
              }}
            >
              <View style={{ flex: 1.4, minWidth: 160 }}>
                <UiText size={14} weight={700}>
                  {row.providerLabel}
                </UiText>
                {row.heldText ? (
                  <UiText size={12} weight={700} color="tx3" numberOfLines={1}>
                    {row.heldText}
                  </UiText>
                ) : null}
              </View>

              {row.cells.map((cell) => {
                const isBuyCol = cell.side === "buy";
                const bestBg = isBuyCol
                  ? tint(palette.inc, 0.14)
                  : tint(palette.acc, 0.16);
                const bestFg = isBuyCol ? "inc" : "acc";
                const actionWord = cell.targetMode === "ban" ? "bán" : "mua";
                return (
                  <View
                    key={`${cell.product}-${cell.side}`}
                    style={{ flex: 1, alignItems: "flex-end" }}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${row.providerLabel} ${INVESTMENT_PRODUCT_LABEL[cell.product]} ${isBuyCol ? "mua vào" : "bán ra"} ${cell.valueText}. Bấm để ghi ${actionWord}`}
                      onPress={() =>
                        onSelectCell(
                          cell.targetMode,
                          cell.product,
                          row.provider,
                        )
                      }
                      style={({ pressed, hovered }) => ({
                        minHeight: 44,
                        paddingVertical: 6,
                        paddingHorizontal: 10,
                        borderRadius: 12,
                        alignItems: "flex-end",
                        justifyContent: "center",
                        backgroundColor: cell.best
                          ? bestBg
                          : pressed || hovered
                            ? palette.s2
                            : "transparent",
                      })}
                    >
                      <UiText
                        size={14}
                        weight={700}
                        color={
                          cell.best
                            ? bestFg
                            : cell.value !== null
                              ? "tx"
                              : "tx3"
                        }
                        numberOfLines={1}
                      >
                        {cell.valueText}
                      </UiText>
                      {cell.delta ? (
                        <UiText
                          size={11}
                          weight={700}
                          color={cell.delta.color}
                          numberOfLines={1}
                        >
                          {cell.delta.text}
                        </UiText>
                      ) : null}
                    </Pressable>
                  </View>
                );
              })}

              <UiText
                size={13}
                weight={700}
                color={row.stampWarning ? "warn" : "tx3"}
                align="right"
                style={{ width: 90 }}
                numberOfLines={1}
              >
                {row.stampText}
              </UiText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
