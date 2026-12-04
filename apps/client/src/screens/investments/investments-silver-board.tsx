import type {
  InvestmentAsset,
  InvestmentProduct,
  InvestmentProvider,
} from "@jars/core";
import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { useState } from "react";
import { View } from "react-native";
import { mixHex, tint } from "../jars/jar-shared";
import type { SilverPriceBoardModel } from "./investment-silver-board-logic";
import {
  SILVER_PRODUCTS,
  SILVER_SPECS,
  type SilverProduct,
} from "./investment-silver-logic";

/** Tab chuyển Vàng | Bạc ở header bảng giá. */
export function AssetBoardTabs({
  asset,
  onChange,
}: {
  asset: InvestmentAsset;
  onChange: (next: InvestmentAsset) => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Loại tài sản"
      style={{
        flexDirection: "row",
        padding: 3,
        borderRadius: 12,
        backgroundColor: palette.s2,
      }}
    >
      {(
        [
          ["gold", "Vàng"],
          ["silver", "Bạc"],
        ] as const
      ).map(([key, label]) => {
        const on = asset === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(key)}
            style={{
              minWidth: 52,
              minHeight: 34,
              paddingHorizontal: 10,
              borderRadius: 9,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: on ? palette.s3 : "transparent",
            }}
          >
            <UiText
              size={13}
              weight={700}
              color={on ? "tx" : "tx3"}
              numberOfLines={1}
            >
              {label}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Thân bảng giá bạc trên mobile (`V2BacDauTu`). */
export function SilverPriceBoardMobileBody({
  board,
  onSelectShop,
}: {
  board: SilverPriceBoardModel;
  onSelectShop: (
    product: InvestmentProduct,
    provider: InvestmentProvider,
  ) => void;
}) {
  const { palette } = useJarsUi();
  const [spec, setSpec] = useState<SilverProduct>("silver_1kg");
  if (board.empty) {
    return (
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
    );
  }
  const specModel = board.mobileBySpec[spec];
  const specLabel = `${SILVER_SPECS[spec].kindLabel} ${SILVER_SPECS[spec].sizeLabel}`;

  return (
    <>
      <View
        accessibilityRole="tablist"
        accessibilityLabel="Quy cách"
        style={{ flexDirection: "row", gap: 6 }}
      >
        {SILVER_PRODUCTS.map((p) => {
          const on = p === spec;
          return (
            <Pressable
              key={p}
              accessibilityRole="tab"
              accessibilityLabel={SILVER_SPECS[p].shortLabel}
              accessibilityState={{ selected: on }}
              onPress={() => setSpec(p)}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 40,
                paddingHorizontal: 2,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: on ? palette.acc : palette.bd,
                backgroundColor: on
                  ? mixHex(palette.acc, palette.s1, 0.12)
                  : palette.s1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UiText
                size={12}
                weight={700}
                color={on ? "tx" : "tx2"}
                numberOfLines={1}
              >
                {SILVER_SPECS[p].shortLabel}
              </UiText>
            </Pressable>
          );
        })}
      </View>

      <View accessibilityLabel={`Bảng giá ${specLabel}`}>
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
            Hãng
          </UiText>
          <UiText
            size={11}
            weight={700}
            color="tx3"
            uppercase
            letterSpacing={0.4}
            align="right"
            style={{ flex: 1, paddingRight: 6 }}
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
            style={{ flex: 1, paddingRight: 6 }}
          >
            Bán ra
          </UiText>
        </View>

        {specModel.rows.map((row) => (
          <Pressable
            key={row.provider}
            accessibilityRole="button"
            accessibilityLabel={row.ariaLabel}
            accessibilityState={{ disabled: row.disabled }}
            disabled={row.disabled}
            onPress={() => onSelectShop(spec, row.provider)}
            style={({ pressed }) => ({
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              minHeight: 60,
              paddingVertical: 10,
              paddingHorizontal: 4,
              borderTopWidth: 1,
              borderTopColor: palette.bd,
              opacity: row.disabled ? 0.55 : 1,
              backgroundColor:
                pressed && !row.disabled ? palette.s2 : "transparent",
            })}
          >
            <View style={{ flex: 1.1, minWidth: 0, gap: 2 }}>
              <UiText size={14} weight={700} lineHeight={18} numberOfLines={1}>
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
                  paddingHorizontal: 6,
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
                  paddingHorizontal: 6,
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

      {specModel.pieceNote ? (
        <View
          style={{
            paddingVertical: 8,
            paddingHorizontal: 10,
            borderRadius: 12,
            backgroundColor: palette.s2,
          }}
        >
          <UiText size={12} weight={700} color="tx2" lineHeight={17}>
            {specModel.pieceNote}
          </UiText>
        </View>
      ) : null}
    </>
  );
}
