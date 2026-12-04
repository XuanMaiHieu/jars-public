import type { AssetPrice, InvestmentAsset, InvestmentEntry } from "@jars/core";
import { UiText, useJarsUi } from "@jars/ui/components";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { buildBuyPriceChartGeometry } from "./investments-chart-logic";
import { vnd } from "./investments-logic";

/** Biểu đồ giá mua vào / chỉ kèm chấm lần mua và đường vốn TB nét đứt (`V2DauTuChiTiet`). */
export function PositionBuyPriceChart({
  prices,
  entries,
  avgCostPerChi,
  asset = "gold",
}: {
  prices: readonly AssetPrice[];
  entries: readonly InvestmentEntry[];
  avgCostPerChi: number | null;
  asset?: InvestmentAsset;
}) {
  const { palette } = useJarsUi();
  const [width, setWidth] = useState(0);
  const height = 120;

  const geom = useMemo(
    () =>
      buildBuyPriceChartGeometry(prices, entries, avgCostPerChi, width, height),
    [prices, entries, avgCostPerChi, width],
  );

  return (
    <View
      accessibilityLabel="Biểu đồ giá mua vào"
      style={{
        padding: 14,
        paddingBottom: 10,
        borderRadius: 20,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 8,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
        }}
      >
        <UiText size={13} weight={700}>
          {asset === "silver" ? "Giá mua vào / lượng" : "Giá mua vào / chỉ"}
        </UiText>
        {geom.hasData ? (
          <UiText size={12} weight={700} color="tx3">
            {`${geom.startLabel} → ${geom.endLabel}`}
          </UiText>
        ) : null}
      </View>

      <View
        onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
        style={{ height, width: "100%" }}
      >
        {width > 0 && geom.hasData ? (
          <>
            <Svg width={width} height={height}>
              <Line
                x1={0}
                x2={width}
                y1={geom.plotTop}
                y2={geom.plotTop}
                stroke={palette.grid}
                strokeWidth={1}
              />
              <Line
                x1={0}
                x2={width}
                y1={geom.plotBottom}
                y2={geom.plotBottom}
                stroke={palette.grid}
                strokeWidth={1}
              />
              {geom.avgY !== null ? (
                <Line
                  x1={0}
                  x2={width}
                  y1={geom.avgY}
                  y2={geom.avgY}
                  stroke={palette.tx3}
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
              ) : null}
              {geom.linePath ? (
                <Path
                  d={geom.linePath}
                  stroke={asset === "silver" ? palette.silver : palette.gold}
                  strokeWidth={2.25}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
              {geom.buyDots.map((b) => (
                <Circle
                  key={b.id}
                  cx={b.x}
                  cy={b.y}
                  r={5}
                  fill={palette.acc}
                  stroke={palette.s1}
                  strokeWidth={2}
                />
              ))}
            </Svg>
            <View
              pointerEvents="none"
              style={{ position: "absolute", left: 0, top: 0 }}
            >
              <UiText size={10} weight={700} color="tx3">
                {geom.topLabel}
              </UiText>
            </View>
            {geom.avgY !== null && avgCostPerChi !== null ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  right: 0,
                  top: Math.max(2, geom.avgY - 16),
                }}
              >
                <UiText size={10} weight={700} color="tx2">
                  {`vốn TB ${vnd(avgCostPerChi)}`}
                </UiText>
              </View>
            ) : null}
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                flexDirection: "row",
                justifyContent: "space-between",
              }}
            >
              <UiText size={10} weight={700} color="tx3">
                {geom.startLabel}
              </UiText>
              <UiText size={10} weight={700} color="tx3">
                {geom.endLabel}
              </UiText>
            </View>
          </>
        ) : (
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiText size={12} color="tx3">
              Chưa có lịch sử giá mua vào
            </UiText>
          </View>
        )}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: palette.acc,
          }}
        />
        <UiText size={12} weight={700} color="tx3">
          Lần mua
        </UiText>
      </View>
    </View>
  );
}
