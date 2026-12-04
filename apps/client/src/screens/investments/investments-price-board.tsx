import {
  INVESTMENT_PRODUCT_LABEL,
  type InvestmentAsset,
  type InvestmentProduct,
  type InvestmentProvider,
} from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { tint } from "../jars/jar-shared";
import type {
  BoardProduct,
  PriceBoardModel,
} from "./investment-price-board-logic";
import type { SilverPriceBoardModel } from "./investment-silver-board-logic";
import { PRODUCTS } from "./investments-logic";
import {
  AssetBoardTabs,
  SilverPriceBoardMobileBody,
} from "./investments-silver-board";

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
  );
}

/** Thẻ "Giá vàng hôm nay" trên mobile (`V2DauTuBangGia.dc.html`). */
export function GoldPriceBoardMobileCard({
  board,
  silverBoard,
  asset,
  onChangeAsset,
  onSelectShop,
}: {
  board: PriceBoardModel;
  silverBoard: SilverPriceBoardModel;
  asset: InvestmentAsset;
  onChangeAsset: (a: InvestmentAsset) => void;
  onSelectShop: (
    product: InvestmentProduct,
    provider: InvestmentProvider,
  ) => void;
}) {
  const { palette } = useJarsUi();
  const [product, setProduct] = useState<BoardProduct>("ring");
  const rows = board.mobileRows[product];
  const isSilver = asset === "silver";
  const stamp = isSilver
    ? silverBoard.empty
      ? "Chưa lấy được giá"
      : silverBoard.mobileStamp
    : board.empty
      ? "Chưa lấy được giá"
      : board.mobileStamp;
  const stampWarn = isSilver
    ? silverBoard.mobileStampWarning
    : board.mobileStampWarning;

  return (
    <View
      accessibilityLabel={isSilver ? "Giá bạc hôm nay" : "Giá vàng hôm nay"}
      style={{
        padding: 14,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 12,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <UiIcon name="sell" size={20} color={isSilver ? "silver" : "gold"} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <UiText size={16} weight={700} numberOfLines={1}>
            {isSilver ? "Giá bạc hôm nay" : "Giá vàng hôm nay"}
          </UiText>
          <UiText
            size={12}
            weight={700}
            color={stampWarn ? "warn" : "tx3"}
            numberOfLines={1}
          >
            {stamp}
          </UiText>
        </View>
        <AssetBoardTabs asset={asset} onChange={onChangeAsset} />
      </View>

      {isSilver ? (
        <>
          <SilverPriceBoardMobileBody
            board={silverBoard}
            onSelectShop={onSelectShop}
          />
          {!silverBoard.empty ? <PriceBoardLegend /> : null}
        </>
      ) : board.empty ? (
        <View
          style={{
            paddingVertical: 14,
            paddingHorizontal: 12,
            borderRadius: 14,
            backgroundColor: palette.s2,
            alignItems: "center",
          }}
        >
          <UiText size={13} weight={700} color="tx3">
            {board.emptyMessage}
          </UiText>
        </View>
      ) : (
        <>
          <View
            accessibilityRole="tablist"
            accessibilityLabel="Sản phẩm"
            style={{
              flexDirection: "row",
              padding: 4,
              borderRadius: 14,
              backgroundColor: palette.s2,
            }}
          >
            {PRODUCTS.map((p) => {
              const on = p === product;
              return (
                <Pressable
                  key={p}
                  accessibilityRole="tab"
                  accessibilityLabel={INVESTMENT_PRODUCT_LABEL[p]}
                  accessibilityState={{ selected: on }}
                  onPress={() => setProduct(p)}
                  style={{
                    flex: 1,
                    minHeight: 44,
                    borderRadius: 10,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: on ? palette.s1 : "transparent",
                  }}
                >
                  <UiText size={14} weight={700} color={on ? "tx" : "tx3"}>
                    {INVESTMENT_PRODUCT_LABEL[p]}
                  </UiText>
                </Pressable>
              );
            })}
          </View>

          <View
            accessibilityLabel={`Bảng giá ${INVESTMENT_PRODUCT_LABEL[product]}`}
          >
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                paddingHorizontal: 4,
                paddingBottom: 6,
              }}
            >
              <UiText
                size={11}
                weight={700}
                color="tx3"
                uppercase
                letterSpacing={0.4}
                style={{ flex: 1.1 }}
              >
                Tiệm
              </UiText>
              <UiText
                size={11}
                weight={700}
                color="tx3"
                uppercase
                letterSpacing={0.4}
                align="right"
                style={{ flex: 1, paddingRight: 8 }}
              >
                Mua vào
              </UiText>
              <UiText
                size={11}
                weight={700}
                color="tx3"
                uppercase
                letterSpacing={0.4}
                align="right"
                style={{ flex: 1, paddingRight: 8 }}
              >
                Bán ra
              </UiText>
            </View>

            {rows.map((row) => (
              <Pressable
                key={row.provider}
                accessibilityRole="button"
                accessibilityLabel={row.ariaLabel}
                onPress={() => onSelectShop(product, row.provider)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  gap: 8,
                  alignItems: "center",
                  minHeight: 60,
                  paddingVertical: 10,
                  paddingHorizontal: 4,
                  borderTopWidth: 1,
                  borderTopColor: palette.bd,
                  backgroundColor: pressed ? palette.s2 : "transparent",
                })}
              >
                <View style={{ flex: 1.1, minWidth: 0, gap: 2 }}>
                  <UiText size={14} weight={700} lineHeight={18}>
                    {row.providerLabel}
                  </UiText>
                  <UiText
                    size={11}
                    weight={700}
                    color={row.subWarning ? "warn" : "tx3"}
                    numberOfLines={1}
                  >
                    {row.sub}
                  </UiText>
                </View>

                <View style={{ flex: 1, alignItems: "flex-end" }}>
                  <View
                    style={{
                      paddingVertical: 6,
                      paddingHorizontal: 4,
                      borderRadius: 12,
                      alignItems: "flex-end",
                      gap: 2,
                      backgroundColor: row.bestBuy
                        ? tint(palette.inc, 0.14)
                        : "transparent",
                    }}
                  >
                    <UiText
                      size={14}
                      weight={700}
                      color={row.bestBuy ? "inc" : row.hasQuote ? "tx" : "tx3"}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      {row.buyText}
                    </UiText>
                    {row.buyDelta ? (
                      <UiText
                        size={11}
                        weight={700}
                        color={row.buyDelta.color}
                        numberOfLines={1}
                      >
                        {row.buyDelta.text}
                      </UiText>
                    ) : null}
                  </View>
                </View>

                <View style={{ flex: 1, alignItems: "flex-end" }}>
                  <View
                    style={{
                      paddingVertical: 6,
                      paddingHorizontal: 4,
                      borderRadius: 12,
                      alignItems: "flex-end",
                      gap: 2,
                      backgroundColor: row.bestSell
                        ? tint(palette.acc, 0.16)
                        : "transparent",
                    }}
                  >
                    <UiText
                      size={14}
                      weight={700}
                      color={row.bestSell ? "acc" : row.hasQuote ? "tx" : "tx3"}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      {row.sellText}
                    </UiText>
                    {row.sellDelta ? (
                      <UiText
                        size={11}
                        weight={700}
                        color={row.sellDelta.color}
                        numberOfLines={1}
                      >
                        {row.sellDelta.text}
                      </UiText>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            ))}
          </View>

          <PriceBoardLegend />

          <UiText size={11} weight={600} color="tx3" lineHeight={15}>
            Mua vào = giá tiệm trả khi bạn bán · Bán ra = giá bạn trả khi mua ·
            ▲▼ so với giá chốt hôm qua. Bấm một tiệm để ghi mua ở tiệm đó.
          </UiText>
        </>
      )}
    </View>
  );
}
