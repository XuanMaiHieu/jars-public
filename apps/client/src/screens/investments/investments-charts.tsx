import type { InvestmentSeriesPoint, InvestmentSeriesRange } from "@jars/core";
import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { useHideBalance } from "../../lib/hide-balance-store";
import { withAlpha } from "../jars/jar-shared";
import {
  buildTotalAssetsChartGeometry,
  RANGE_OPTIONS,
} from "./investments-chart-logic";

export { PositionBuyPriceChart } from "./investment-buy-price-chart";

/** Biểu đồ Tổng tài sản chồng (tiền mặt + vàng, đáy 0) theo `V2DauTu` / `V2DesktopDauTu`. */
export function TotalAssetsChart({
  range,
  onChangeRange,
  points,
  wide = false,
}: {
  range: InvestmentSeriesRange;
  onChangeRange: (r: InvestmentSeriesRange) => void;
  points: readonly InvestmentSeriesPoint[];
  wide?: boolean;
}) {
  const { palette } = useJarsUi();
  const { hidden } = useHideBalance();
  const [width, setWidth] = useState(0);
  const chartHeight = wide ? 170 : 130;

  const geom = useMemo(
    () => buildTotalAssetsChartGeometry(points, width, chartHeight, { hidden }),
    [points, width, chartHeight, hidden],
  );

  const rangeTabs = (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Khoảng thời gian"
      style={{
        flexDirection: "row",
        padding: 3,
        borderRadius: 12,
        backgroundColor: palette.s2,
      }}
    >
      {RANGE_OPTIONS.map((opt) => {
        const active = opt.value === range;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChangeRange(opt.value)}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            style={{
              ...(wide ? { paddingHorizontal: 12 } : { flex: 1 }),
              minWidth: 44,
              minHeight: 36,
              borderRadius: 9,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: active ? palette.s3 : "transparent",
            }}
          >
            <UiText
              size={13}
              weight={700}
              color={active ? "tx" : "tx3"}
              numberOfLines={1}
            >
              {opt.label}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View
      accessibilityLabel="Biểu đồ tổng tài sản"
      style={{
        padding: wide ? 18 : 14,
        paddingBottom: wide ? 14 : 10,
        borderRadius: wide ? 22 : 20,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: wide ? 10 : 8,
      }}
    >
      {wide ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <UiText size={15} weight={700}>
            Tổng tài sản theo ngày
          </UiText>
          {rangeTabs}
        </View>
      ) : (
        rangeTabs
      )}

      <View
        onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
        style={{ height: chartHeight, width: "100%" }}
      >
        {width > 0 && geom.hasData ? (
          <>
            <Svg width={width} height={chartHeight}>
              {geom.gridYs.map((y, idx) => (
                <Line
                  // biome-ignore lint/suspicious/noArrayIndexKey: 3 đường lưới cố định
                  key={`grid-${idx}`}
                  x1={0}
                  x2={width}
                  y1={y}
                  y2={y}
                  stroke={palette.grid}
                  strokeWidth={1}
                />
              ))}
              {geom.totalAreaPath ? (
                <Path
                  d={geom.totalAreaPath}
                  fill={palette.cash}
                  fillOpacity={0.14}
                />
              ) : null}
              {geom.goldAreaPath ? (
                <Path
                  d={geom.goldAreaPath}
                  fill={palette.gold}
                  fillOpacity={0.35}
                />
              ) : null}
              {geom.silverAreaPath ? (
                <Path
                  d={geom.silverAreaPath}
                  fill={palette.silver}
                  fillOpacity={0.45}
                />
              ) : null}
              {geom.totalLinePath ? (
                <Path
                  d={geom.totalLinePath}
                  stroke={palette.acc}
                  strokeWidth={wide ? 2.5 : 2.25}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
              <Circle
                cx={geom.endX}
                cy={geom.endY}
                r={wide ? 4 : 3.5}
                fill={palette.acc}
                stroke={palette.s1}
                strokeWidth={2}
              />
            </Svg>
            {geom.topValueLabel !== "" ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: 0,
                  top: (geom.gridYs[0] ?? 18) - 15,
                }}
              >
                <UiText size={10} weight={700} color="tx3">
                  {geom.topValueLabel}
                </UiText>
              </View>
            ) : null}
            {wide && geom.midValueLabel !== "" ? (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: 0,
                  top: (geom.gridYs[1] ?? 85) - 15,
                }}
              >
                <UiText size={10} weight={700} color="tx3">
                  {geom.midValueLabel}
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
                {geom.xStartLabel}
              </UiText>
              {geom.xMidLabel ? (
                <UiText size={10} weight={700} color="tx3">
                  {geom.xMidLabel}
                </UiText>
              ) : null}
              <UiText size={10} weight={700} color="tx3">
                {geom.xEndLabel}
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
              Chưa có dữ liệu biểu đồ
            </UiText>
          </View>
        )}
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              width: 14,
              height: 3,
              borderRadius: 2,
              backgroundColor: palette.acc,
            }}
          />
          <UiText size={12} weight={700} color="tx3">
            Tổng tài sản
          </UiText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              backgroundColor: withAlpha(palette.silver, 0.6),
            }}
          />
          <UiText size={12} weight={700} color="tx3">
            Bạc
          </UiText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              backgroundColor: withAlpha(palette.gold, 0.55),
            }}
          />
          <UiText size={12} weight={700} color="tx3">
            Vàng
          </UiText>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              backgroundColor: withAlpha(palette.cash, 0.3),
            }}
          />
          <UiText size={12} weight={700} color="tx3">
            Tiền mặt
          </UiText>
        </View>
      </View>
    </View>
  );
}
