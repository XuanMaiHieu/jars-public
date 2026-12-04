import {
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentProduct,
  type InvestmentProvider,
} from "@jars/core";
import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { tint } from "../jars/jar-shared";
import {
  SILVER_DESKTOP_TABLE_LAYOUT,
  type SilverPriceBoardModel,
  silverDesktopProviderGroupMinWidth,
  silverDesktopTableContentWidth,
} from "./investment-silver-board-logic";
import { SILVER_PROVIDERS } from "./investment-silver-logic";

/** Thân ma trận giá bạc trên desktop (`V2DesktopBac`). */
export function SilverPriceBoardDesktopBody({
  board,
  onSelectCell,
}: {
  board: SilverPriceBoardModel;
  onSelectCell: (
    mode: "mua" | "ban",
    product: InvestmentProduct,
    provider: InvestmentProvider,
  ) => void;
}) {
  const { palette } = useJarsUi();
  const layout = SILVER_DESKTOP_TABLE_LAYOUT;
  const providerGroupMinWidth = silverDesktopProviderGroupMinWidth();
  // ScrollView ngang trên web không cho khung nội dung bề rộng xác định, nên
  // flexGrow không chặn được cột giãn theo chữ: đo khung rồi đặt width cụ thể.
  const [viewportWidth, setViewportWidth] = useState(0);
  if (board.empty) {
    return (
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
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator
      onLayout={(e) => setViewportWidth(e.nativeEvent.layout.width)}
      contentContainerStyle={{
        width: silverDesktopTableContentWidth(viewportWidth),
      }}
    >
      <View accessibilityLabel="Bảng giá bạc" style={{ width: "100%" }}>
        <View
          style={{
            flexDirection: "row",
            gap: 10,
            paddingTop: 8,
            paddingHorizontal: 18,
            borderTopWidth: 1,
            borderTopColor: palette.bd,
            backgroundColor: palette.s2,
          }}
        >
          <View
            style={{ flex: layout.specFlex, minWidth: layout.specMinWidth }}
          />
          {SILVER_PROVIDERS.map((p) => (
            <View
              key={p}
              style={{
                flex: layout.priceFlex * 2,
                minWidth: providerGroupMinWidth,
                paddingBottom: 6,
                borderBottomWidth: 1,
                borderBottomColor: palette.bd,
                alignItems: "center",
              }}
            >
              <UiText size={12} weight={700} color="tx2" numberOfLines={1}>
                {INVESTMENT_PROVIDER_LABEL[p]}
              </UiText>
            </View>
          ))}
        </View>

        <View
          style={{
            flexDirection: "row",
            gap: 10,
            paddingVertical: 6,
            paddingHorizontal: 18,
            backgroundColor: palette.s2,
          }}
        >
          <UiText
            size={11}
            weight={700}
            color="tx3"
            uppercase
            letterSpacing={0.4}
            style={{ flex: layout.specFlex, minWidth: layout.specMinWidth }}
          >
            Quy cách
          </UiText>
          {SILVER_PROVIDERS.map((p) => (
            <View
              key={p}
              style={{
                flex: layout.priceFlex * 2,
                minWidth: providerGroupMinWidth,
                flexDirection: "row",
                gap: layout.gap,
              }}
            >
              <UiText
                size={11}
                weight={700}
                color="tx3"
                uppercase
                align="right"
                style={{
                  flex: layout.priceFlex,
                  minWidth: layout.priceMinWidth,
                  paddingRight: 8,
                }}
                numberOfLines={1}
              >
                Mua vào
              </UiText>
              <UiText
                size={11}
                weight={700}
                color="tx3"
                uppercase
                align="right"
                style={{
                  flex: layout.priceFlex,
                  minWidth: layout.priceMinWidth,
                  paddingRight: 8,
                }}
                numberOfLines={1}
              >
                Bán ra
              </UiText>
            </View>
          ))}
        </View>

        {board.desktopRows.map((row) => (
          <View
            key={row.product}
            style={{
              flexDirection: "row",
              gap: 10,
              alignItems: "center",
              minHeight: 56,
              paddingVertical: 6,
              paddingHorizontal: 18,
              borderTopWidth: 1,
              borderTopColor: palette.bd,
            }}
          >
            <View
              style={{ flex: layout.specFlex, minWidth: layout.specMinWidth }}
            >
              <UiText size={14} weight={700} numberOfLines={1}>
                {row.name}
              </UiText>
              {row.heldText ? (
                <UiText size={12} weight={700} color="tx3" numberOfLines={1}>
                  {row.heldText}
                </UiText>
              ) : null}
            </View>

            {row.groups.map((group) => (
              <View
                key={group.provider}
                style={{
                  flex: layout.priceFlex * 2,
                  minWidth: providerGroupMinWidth,
                  flexDirection: "row",
                  gap: layout.gap,
                }}
              >
                {group.cells.map((cell) => {
                  const isBuy = cell.side === "buy";
                  const bestBg = isBuy
                    ? tint(palette.inc, 0.14)
                    : tint(palette.acc, 0.16);
                  const bestFg = isBuy ? "inc" : "acc";
                  if (!cell.hasQuote) {
                    return (
                      <View
                        key={cell.side}
                        style={{
                          flex: layout.priceFlex,
                          minWidth: layout.priceMinWidth,
                          alignItems: "flex-end",
                          justifyContent: "center",
                          paddingVertical: 6,
                          paddingHorizontal: 8,
                        }}
                      >
                        <UiText
                          size={14}
                          weight={700}
                          color="tx3"
                          numberOfLines={1}
                        >
                          —
                        </UiText>
                      </View>
                    );
                  }
                  return (
                    <View
                      key={cell.side}
                      style={{
                        flex: layout.priceFlex,
                        minWidth: layout.priceMinWidth,
                        alignItems: "flex-end",
                      }}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${INVESTMENT_PROVIDER_LABEL[group.provider]} ${row.name} ${isBuy ? "mua vào" : "bán ra"} ${cell.valueText}`}
                        onPress={() =>
                          onSelectCell(
                            cell.targetMode,
                            row.product,
                            group.provider,
                          )
                        }
                        style={({ pressed, hovered }) => ({
                          minHeight: 44,
                          paddingVertical: 6,
                          paddingHorizontal: 8,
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
                          color={cell.best ? bestFg : "tx"}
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
              </View>
            ))}
          </View>
        ))}

        <View
          style={{
            paddingVertical: 10,
            paddingHorizontal: 18,
            borderTopWidth: 1,
            borderTopColor: palette.bd,
          }}
        >
          <UiText size={12} weight={600} color="tx3">
            {board.desktopFooterNote}
          </UiText>
        </View>
      </View>
    </ScrollView>
  );
}
