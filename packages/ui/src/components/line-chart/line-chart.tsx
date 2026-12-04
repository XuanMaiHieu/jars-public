import { useMemo, useState } from "react";
import { type LayoutChangeEvent, View } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";
import { Pressable } from "../shared/pressable";
import { resolveUiColor, type UiColor } from "../shared/ui-color";
import { useJarsUi } from "../shared/ui-context";
import { UiText } from "../shared/ui-text";
import {
  areaPath,
  formatAxisMoney,
  linePath,
  niceTicks,
  selectedDots,
} from "./line-chart-logic";

export interface LineChartSeries {
  /** Một giá trị mỗi cột; `null` = không vẽ (đường dừng ở hôm nay). */
  values: readonly (number | null)[];
  /** Token màu (`exp`, `inc`, `tx3`…) hoặc mã màu cố định. */
  color: UiColor;
  dashed?: boolean | undefined;
  /** Tô nhạt vùng dưới đường. */
  area?: boolean | undefined;
}

export interface LineChartProps {
  series: readonly LineChartSeries[];
  /** Nhãn trục X, một phần tử mỗi cột; `null` = không ghi. */
  xLabels: readonly (string | null)[];
  /** Nhãn đọc màn hình cho từng cột (vùng chạm). Thiếu → nhãn trục hoặc "Cột n". */
  columnLabels?: readonly string[] | undefined;
  selectedIndex: number;
  onSelect: (index: number) => void;
  /** Tổng chiều cao (gồm hàng nhãn trục X). */
  height: number;
  accessibilityLabel?: string | undefined;
}

const PAD_LEFT = 44;
const PAD_RIGHT = 8;
const PAD_TOP = 10;
const X_LABEL_H = 22;
const Y_LABEL_W = 38;
const LABEL_SIZE = 11;
const DASH = "4 4";

/** Biểu đồ đường (react-native-svg): lưới, trục Y "đẹp", con trỏ + chấm ở điểm đang chọn. */
export function LineChart({
  series,
  xLabels,
  columnLabels,
  selectedIndex,
  onSelect,
  height,
  accessibilityLabel,
}: LineChartProps) {
  const { palette } = useJarsUi();
  const [width, setWidth] = useState(0);
  const count = xLabels.length;

  const maxValue = useMemo(() => {
    let m = 0;
    for (const s of series) {
      for (const v of s.values) if (v !== null && v > m) m = v;
    }
    return m;
  }, [series]);
  const ticks = useMemo(() => niceTicks(maxValue), [maxValue]);

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(Math.round(e.nativeEvent.layout.width));
  };

  const plotBottom = height - X_LABEL_H;
  const plotRight = width - PAD_RIGHT;
  const xAt = (i: number) =>
    count <= 1
      ? PAD_LEFT
      : PAD_LEFT + ((plotRight - PAD_LEFT) * i) / (count - 1);
  const yAt = (v: number) =>
    plotBottom - ((plotBottom - PAD_TOP) * Math.min(v, ticks.max)) / ticks.max;

  const sel = Math.min(Math.max(selectedIndex, 0), Math.max(count - 1, 0));
  const colStep = count > 1 ? (plotRight - PAD_LEFT) / (count - 1) : 0;

  return (
    <View
      onLayout={onLayout}
      accessibilityLabel={accessibilityLabel}
      style={{ height, width: "100%" }}
    >
      {width > 0 ? (
        <>
          <Svg
            width={width}
            height={height}
            style={{ position: "absolute", left: 0, top: 0 }}
          >
            {ticks.ticks.map((t) => (
              <Path
                key={t}
                d={`M${PAD_LEFT} ${yAt(t).toFixed(1)}H${plotRight}`}
                stroke={palette.bd}
                strokeOpacity={0.6}
                strokeWidth={1}
                fill="none"
              />
            ))}
            {series.map((s, idx) => {
              const color = resolveUiColor(palette, s.color);
              const key = `${idx}`;
              return (
                <G key={key}>
                  {s.area ? (
                    <Path
                      d={areaPath(s.values, xAt, yAt, plotBottom)}
                      fill={color}
                      fillOpacity={0.1}
                    />
                  ) : null}
                  <Path
                    d={linePath(s.values, xAt, yAt)}
                    stroke={color}
                    strokeWidth={s.dashed ? 1.75 : 2.75}
                    strokeOpacity={s.dashed ? 0.8 : 1}
                    {...(s.dashed ? { strokeDasharray: DASH } : null)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </G>
              );
            })}
            {count > 0 ? (
              <Path
                d={`M${xAt(sel).toFixed(1)} ${PAD_TOP}V${plotBottom}`}
                stroke={resolveUiColor(palette, "tx2")}
                strokeWidth={1}
                strokeDasharray="2 3"
                fill="none"
              />
            ) : null}
            {selectedDots(series, sel).map((d) => {
              const color = resolveUiColor(palette, d.color);
              const cy = yAt(d.value);
              if (d.kind === "prev") {
                return (
                  <Circle
                    key={`dot-${d.index}`}
                    cx={xAt(sel)}
                    cy={cy}
                    r={3.5}
                    fill={color}
                  />
                );
              }
              if (d.kind === "hollow") {
                return (
                  <Circle
                    key={`dot-${d.index}`}
                    cx={xAt(sel)}
                    cy={cy}
                    r={6}
                    fill={palette.s1}
                    stroke={color}
                    strokeWidth={2.5}
                  />
                );
              }
              return (
                <Circle
                  key={`dot-${d.index}`}
                  cx={xAt(sel)}
                  cy={cy}
                  r={5}
                  fill={color}
                  stroke={palette.s1}
                  strokeWidth={2.5}
                />
              );
            })}
          </Svg>

          {ticks.ticks.map((t) => (
            <View
              key={`y-${t}`}
              pointerEvents="none"
              style={{
                position: "absolute",
                left: 0,
                top: yAt(t) - 7,
                width: Y_LABEL_W,
              }}
            >
              <UiText
                size={LABEL_SIZE}
                lineHeight={14}
                weight={700}
                color="tx3"
                align="right"
                numberOfLines={1}
              >
                {formatAxisMoney(t)}
              </UiText>
            </View>
          ))}

          {xLabels.map((label, i) =>
            label === null ? null : (
              <View
                // biome-ignore lint/suspicious/noArrayIndexKey: cột cố định theo vị trí
                key={`x-${i}`}
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: plotBottom + 6,
                  left: xAt(i) - 18,
                  width: 36,
                }}
              >
                <UiText
                  size={LABEL_SIZE}
                  lineHeight={14}
                  weight={700}
                  color={i === sel ? "tx" : "tx3"}
                  align="center"
                  numberOfLines={1}
                >
                  {label}
                </UiText>
              </View>
            ),
          )}

          {xLabels.map((label, i) => {
            const half = colStep / 2;
            const left = Math.max(xAt(i) - half, 0);
            const right = Math.min(xAt(i) + half, width);
            return (
              <Pressable
                // biome-ignore lint/suspicious/noArrayIndexKey: cột cố định theo vị trí
                key={`hit-${i}`}
                accessibilityRole="button"
                accessibilityLabel={
                  columnLabels?.[i] ?? label ?? `Cột ${i + 1}`
                }
                accessibilityState={{ selected: i === sel }}
                onPress={() => onSelect(i)}
                onHoverIn={() => onSelect(i)}
                style={{
                  position: "absolute",
                  left,
                  width: Math.max(right - left, 1),
                  top: 0,
                  height: plotBottom,
                }}
              />
            );
          })}
        </>
      ) : null}
    </View>
  );
}
