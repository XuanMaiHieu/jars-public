import type { StatsPeriod } from "@jars/core";
import {
  CategoryIcon,
  dim,
  fontSize,
  LineChart,
  Pressable,
  resolveUiColor,
  SegmentedControl,
  SkeletonBox,
  type UiColor,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import type {
  CardTone,
  ChartData,
  HeadInfo,
  SelectionInfo,
  StatCardInfo,
  TopRow,
} from "./stats-logic";

const PERIOD_OPTIONS = [
  { value: "week", label: "Tuần" },
  { value: "month", label: "Tháng" },
  { value: "year", label: "Năm" },
] as const;

export function PeriodTabs({
  value,
  onChange,
  width,
}: {
  value: StatsPeriod;
  onChange: (p: StatsPeriod) => void;
  width?: number | undefined;
}) {
  return (
    <SegmentedControl<StatsPeriod>
      options={PERIOD_OPTIONS}
      value={value}
      onChange={onChange}
      accessibilityLabel="Kỳ thống kê"
      style={width ? { width } : undefined}
    />
  );
}

function NavButton({
  icon,
  label,
  disabled,
  onPress,
  bordered,
}: {
  icon: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
  bordered: boolean;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: dim.touch,
        height: dim.touch,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? palette.s3 : palette.s1,
        borderWidth: bordered ? 1 : 0,
        borderColor: palette.bd,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <UiIcon name={icon} color="tx" />
    </Pressable>
  );
}

/** Hàng ‹ tên kỳ › : mobile căn giữa, desktop căn trái cỡ lớn. */
export function PeriodNav({
  title,
  subtitle,
  canNext,
  onPrev,
  onNext,
  desktop,
}: {
  title: string;
  subtitle: string;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  desktop: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: desktop ? "flex-start" : "space-between",
        gap: desktop ? 8 : 0,
      }}
    >
      <NavButton
        icon="chevron_left"
        label="Kỳ trước"
        disabled={false}
        onPress={onPrev}
        bordered={desktop}
      />
      <View
        style={{
          alignItems: desktop ? "flex-start" : "center",
          marginHorizontal: desktop ? 8 : 0,
        }}
      >
        <UiText
          size={desktop ? fontSize.titleDesktop : 17}
          weight={700}
          accessibilityRole="header"
        >
          {title}
        </UiText>
        <UiText size={desktop ? fontSize.small : 12} weight={600} color="tx3">
          {subtitle}
        </UiText>
      </View>
      <NavButton
        icon="chevron_right"
        label="Kỳ sau"
        disabled={!canNext}
        onPress={onNext}
        bordered={desktop}
      />
    </View>
  );
}

/** Thêm độ trong suốt cho mã màu hex `#RRGGBB` của palette. */
function tint(hex: string, alpha: number): string {
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0");
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? `${hex}${a}` : hex;
}

function Card({
  children,
  padding,
  radius = 22,
  style,
}: {
  children: React.ReactNode;
  padding:
    | number
    | { top: number; right: number; bottom: number; left: number };
  radius?: number;
  style?: object;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        borderRadius: radius,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        ...(typeof padding === "number"
          ? { padding }
          : {
              paddingTop: padding.top,
              paddingRight: padding.right,
              paddingBottom: padding.bottom,
              paddingLeft: padding.left,
            }),
        ...style,
      }}
    >
      {children}
    </View>
  );
}

function DeltaChip({ delta }: { delta: NonNullable<HeadInfo["delta"]> }) {
  const { palette } = useJarsUi();
  const color: UiColor =
    delta.direction === "up"
      ? "exp"
      : delta.direction === "down"
        ? "inc"
        : "tx2";
  return (
    <View
      accessible
      accessibilityLabel={`Thay đổi so với kỳ trước ${delta.text}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 2,
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: tint(resolveUiColor(palette, color), 0.16),
      }}
    >
      {delta.direction === "flat" ? null : (
        <UiIcon
          name={delta.direction === "up" ? "arrow_upward" : "arrow_downward"}
          size={16}
          color={color}
        />
      )}
      <UiText size={fontSize.small} weight={700} color={color}>
        {delta.text}
      </UiText>
    </View>
  );
}

function SelectionStrip({
  info,
  desktop,
}: {
  info: SelectionInfo;
  desktop: boolean;
}) {
  const { palette } = useJarsUi();
  const cells: {
    label: string;
    value: string;
    kind: "exp" | "inc" | "prev";
    compare: SelectionInfo["prevCompare"];
  }[] = [
    {
      label: info.expenseLabel,
      value: info.expense,
      kind: "exp",
      compare: null,
    },
    { label: info.incomeLabel, value: info.income, kind: "inc", compare: null },
    {
      label: info.prevLabel,
      value: info.prev,
      kind: "prev",
      compare: info.prevCompare,
    },
  ];
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        marginTop: desktop ? 14 : 12,
        paddingTop: 10,
        paddingBottom: 12,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: palette.s2,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <UiIcon name="radio_button_checked" size={16} color="tx3" />
          <UiText size={desktop ? 15 : 13} weight={700} numberOfLines={1}>
            {info.title}
          </UiText>
        </View>
        <UiText size={12} weight={700} color="tx3" numberOfLines={1}>
          {"Thu − Chi "}
          <UiText
            size={12}
            weight={700}
            color={info.netNegative ? "err" : "inc"}
          >
            {info.net}
          </UiText>
        </UiText>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {cells.map((c) => (
          <View
            key={c.kind}
            style={{ flex: 1, flexBasis: 0, minWidth: 0, gap: 3 }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                minWidth: 0,
              }}
            >
              <View
                style={
                  c.kind === "prev"
                    ? {
                        width: 14,
                        height: 0,
                        borderTopWidth: 2,
                        borderStyle: "dashed",
                        borderColor: resolveUiColor(palette, "tx3"),
                      }
                    : {
                        width: 14,
                        height: 3,
                        borderRadius: 2,
                        backgroundColor: resolveUiColor(palette, c.kind),
                      }
                }
              />
              <View style={{ flexShrink: 1, minWidth: 0 }}>
                <UiText size={12} weight={700} color="tx2" numberOfLines={1}>
                  {c.label}
                </UiText>
              </View>
            </View>
            <UiText
              size={desktop ? 18 : 15}
              weight={700}
              color={c.kind === "prev" ? "tx2" : "tx"}
              numberOfLines={1}
            >
              {c.value}
            </UiText>
            <View style={{ height: 15 }}>
              {c.compare ? (
                <UiText
                  size={11}
                  weight={700}
                  color={c.compare.tone}
                  numberOfLines={1}
                >
                  {c.compare.text}
                </UiText>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export interface ChartCardProps {
  head: HeadInfo;
  data: ChartData;
  xLabels: (string | null)[];
  columnLabels: string[];
  selected: number;
  onSelect: (i: number) => void;
  info: SelectionInfo;
  empty: boolean;
  desktop: boolean;
}

/** Thẻ biểu đồ: số chi + % + dải điểm chọn + đường + chú thích. */
export function ChartCard({
  head,
  data,
  xLabels,
  columnLabels,
  selected,
  onSelect,
  info,
  empty,
  desktop,
}: ChartCardProps) {
  return (
    <Card
      padding={desktop ? { top: 20, right: 22, bottom: 20, left: 22 } : 16}
      radius={desktop ? 20 : 22}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
        }}
      >
        <View style={{ flexShrink: 1 }}>
          <UiText size={fontSize.small} weight={700} color="tx2">
            {head.label}
          </UiText>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 10,
              marginTop: 2,
            }}
          >
            <UiText size={desktop ? 30 : 26} weight={700} numberOfLines={1}>
              {head.amount}
              <UiText size={desktop ? 16 : 15} weight={700} color="tx3">
                {" ₫"}
              </UiText>
            </UiText>
            {desktop && head.delta ? <DeltaChip delta={head.delta} /> : null}
          </View>
          <UiText size={desktop ? fontSize.small : 12} color="tx3">
            {head.compareText}
          </UiText>
        </View>
        {!desktop && head.delta ? (
          <View style={{ marginTop: 4 }}>
            <DeltaChip delta={head.delta} />
          </View>
        ) : null}
      </View>

      <SelectionStrip info={info} desktop={desktop} />

      <View style={{ marginTop: desktop ? 16 : 10 }}>
        <LineChart
          series={[
            { values: data.prev, color: "tx3", dashed: true },
            { values: data.income, color: "inc" },
            { values: data.expense, color: "exp", area: true },
          ]}
          xLabels={xLabels}
          columnLabels={columnLabels}
          selectedIndex={selected}
          onSelect={onSelect}
          height={desktop ? 300 : 196}
          accessibilityLabel={`${head.label}: ${head.amount} đồng, ${head.compareText}`}
        />
        {empty ? (
          <UiText
            size={fontSize.small}
            weight={600}
            color="tx3"
            align="center"
            style={{ marginTop: 4 }}
          >
            Chưa có giao dịch trong kỳ này
          </UiText>
        ) : null}
      </View>
    </Card>
  );
}

/** 4 ô số: mobile lưới 2×2, desktop một hàng. */
export function StatCards({
  cards,
  desktop,
}: {
  cards: StatCardInfo[];
  desktop: boolean;
}) {
  const toneColor = (t: CardTone): UiColor => t;
  return (
    <View
      accessibilityLabel="Tổng kết kỳ"
      style={{
        flexDirection: "row",
        flexWrap: desktop ? "nowrap" : "wrap",
        gap: desktop ? 16 : 10,
      }}
    >
      {cards.map((c) => (
        <View
          key={c.label}
          style={{
            flexGrow: 1,
            flexBasis: desktop ? 0 : "45%",
            minWidth: 0,
          }}
        >
          <Card padding={desktop ? 18 : 12} radius={desktop ? 20 : 16}>
            <UiText
              size={desktop ? fontSize.small : 12}
              weight={desktop ? 600 : 700}
              color={desktop ? "tx2" : "tx3"}
              uppercase={!desktop}
              letterSpacing={desktop ? undefined : 0.6}
            >
              {c.label}
            </UiText>
            <View style={{ marginTop: 4 }}>
              <UiText
                size={desktop ? 24 : 16}
                weight={700}
                color={toneColor(c.tone)}
                numberOfLines={1}
              >
                {c.value}
              </UiText>
            </View>
            <UiText
              size={desktop ? fontSize.small : 12}
              color="tx3"
              numberOfLines={1}
            >
              {c.sub}
            </UiText>
          </Card>
        </View>
      ))}
    </View>
  );
}

/** "Chi nhiều nhất": icon + tên + số tiền + thanh % + "X% · N lần". */
export function TopList({
  rows,
  totalText,
  desktop,
  onOpenCategory,
}: {
  rows: TopRow[];
  totalText: string;
  desktop: boolean;
  /** Bấm một dòng → mở tìm kiếm theo danh mục đó (PRD-03 §2). */
  onOpenCategory: (categoryId: string) => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Card
      padding={
        desktop
          ? { top: 18, right: 18, bottom: 8, left: 18 }
          : { top: 14, right: 14, bottom: 6, left: 14 }
      }
      radius={desktop ? 20 : 22}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
          paddingHorizontal: 2,
          paddingBottom: desktop ? 8 : 6,
        }}
      >
        <UiText
          size={desktop ? 16 : 15}
          weight={700}
          accessibilityRole="header"
        >
          Chi nhiều nhất
        </UiText>
        <UiText size={fontSize.caption} weight={700} color="tx3">
          {totalText}
        </UiText>
      </View>
      {rows.length === 0 ? (
        <View style={{ paddingVertical: 16 }}>
          <UiText size={fontSize.small} weight={600} color="tx3" align="center">
            Chưa có khoản chi trong kỳ này
          </UiText>
        </View>
      ) : (
        rows.map((r, i) => (
          <Pressable
            key={r.id}
            accessibilityRole="button"
            accessibilityLabel={`${r.name}, ${r.amountText} đồng, ${r.detail}`}
            accessibilityHint="Xem các giao dịch của danh mục này"
            onPress={() => onOpenCategory(r.id)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              minHeight: dim.touch,
              paddingVertical: desktop ? 11 : 10,
              paddingHorizontal: 2,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: palette.bd,
            }}
          >
            <CategoryIcon icon={r.icon} color={r.color} size="xs" />
            <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <UiText size={14} weight={700} numberOfLines={1}>
                    {r.name}
                  </UiText>
                </View>
                <UiText size={14} weight={700} numberOfLines={1}>
                  {r.amountText}
                </UiText>
              </View>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <View
                  style={{
                    flex: 1,
                    height: 6,
                    borderRadius: 999,
                    backgroundColor: palette.s3,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      width: `${r.percent}%`,
                      height: 6,
                      borderRadius: 999,
                      backgroundColor: r.color ?? palette.tx3,
                    }}
                  />
                </View>
                <View style={{ width: 78 }}>
                  <UiText
                    size={fontSize.caption}
                    weight={600}
                    color="tx3"
                    align="right"
                    numberOfLines={1}
                  >
                    {r.detail}
                  </UiText>
                </View>
              </View>
            </View>
          </Pressable>
        ))
      )}
    </Card>
  );
}

/** Khung xương khi đang tải. */
export function StatsSkeleton({ desktop }: { desktop: boolean }) {
  return (
    <View
      accessibilityLabel="Đang tải"
      accessibilityRole="progressbar"
      style={{ gap: desktop ? 16 : 14 }}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {[0, 1, 2, 3].map((i) => (
          <SkeletonBox
            key={i}
            tone="s1"
            bordered
            borderRadius={desktop ? 20 : 16}
            style={{
              flexGrow: 1,
              flexBasis: desktop ? 0 : "45%",
              minWidth: 0,
              padding: desktop ? 18 : 12,
              gap: 8,
            }}
          >
            <SkeletonBox width="52%" height={11} borderRadius={5} tone="s2" />
            <SkeletonBox width="72%" height={22} borderRadius={7} tone="s3" />
            <SkeletonBox width="44%" height={11} borderRadius={5} tone="s2" />
          </SkeletonBox>
        ))}
      </View>
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={20}
        style={{ padding: desktop ? 20 : 16, gap: 12 }}
      >
        <SkeletonBox width="38%" height={16} borderRadius={6} tone="s3" />
        <SkeletonBox
          width="100%"
          height={desktop ? 320 : 220}
          borderRadius={14}
          tone="s2"
        />
      </SkeletonBox>
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={desktop ? 20 : 22}
        style={{ padding: desktop ? 18 : 14, gap: 12 }}
      >
        <SkeletonBox width="42%" height={15} borderRadius={6} tone="s3" />
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
          >
            <SkeletonBox width={30} height={30} borderRadius={10} tone="s2" />
            <View style={{ flex: 1, gap: 5 }}>
              <SkeletonBox width="48%" height={13} borderRadius={5} tone="s3" />
              <SkeletonBox
                width="100%"
                height={6}
                borderRadius={999}
                tone="s2"
              />
            </View>
            <SkeletonBox width={70} height={13} borderRadius={5} tone="s3" />
          </View>
        ))}
      </SkeletonBox>
    </View>
  );
}
