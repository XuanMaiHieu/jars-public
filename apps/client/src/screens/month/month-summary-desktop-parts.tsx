import { radius, spacing, typeScale } from "@jars/ui";
import {
  dim,
  fontSize,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { mixHex } from "../transaction-form/color-logic";
import { maskBalanceText, maskOpeningText } from "./hide-balance-logic";
import type { MonthSummaryViewModel } from "./month-summary-logic";
import {
  DualToneBar,
  ProjectedPill,
  type SummaryDataProps,
  useSummaryModel,
} from "./month-summary-shared-parts";

function StatTile({
  icon,
  tone,
  label,
  value,
  compact,
}: {
  icon: string;
  tone: "inc" | "exp";
  label: string;
  value: string;
  compact: boolean;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        backgroundColor: palette.s2,
        borderRadius: radius.button,
        paddingVertical: compact ? spacing[2] : 10,
        paddingHorizontal: compact ? spacing[3] : 14,
        minWidth: compact ? 136 : 158,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        <UiIcon name={icon} size={15} color={tone} />
        <UiText
          size={typeScale.small.size}
          weight={600}
          color="tx3"
          numberOfLines={1}
        >
          {label}
        </UiText>
      </View>
      <UiText
        size={compact ? typeScale.bodyLg.size : 19}
        lineHeight={compact ? 21 : 24}
        weight={700}
        color={tone}
        numberOfLines={1}
        style={{ marginTop: 3 }}
      >
        {value}
      </UiText>
    </View>
  );
}

function DesktopEquation({
  model,
  hideBalance,
}: {
  model: MonthSummaryViewModel;
  hideBalance: boolean;
}) {
  const { opening, adjustment, loan, invest } = model;
  return (
    <>
      <UiIcon name={opening.icon} size={15} color="tx3" />
      {opening.hasAmount ? (
        <>
          <UiText size={typeScale.small.size} color="tx2">
            {opening.label}:{" "}
            <UiText
              size={typeScale.small.size}
              weight={700}
              color={opening.valueTone}
            >
              {maskOpeningText(opening.valueText, hideBalance)}
            </UiText>
          </UiText>
          <UiText size={typeScale.small.size} color="tx3">
            +
          </UiText>
          <UiText size={typeScale.small.size} weight={700} color="inc">
            {model.incomeUnsignedText}
          </UiText>
          <UiText size={typeScale.small.size} color="tx3">
            −
          </UiText>
          <UiText size={typeScale.small.size} weight={700} color="exp">
            {model.expenseUnsignedText}
          </UiText>
          {loan ? (
            <>
              <UiText size={typeScale.small.size} color="tx3">
                {loan.operator}
              </UiText>
              <UiText size={typeScale.small.size} weight={700} color="tx2">
                {loan.equationText}
              </UiText>
            </>
          ) : null}
          {invest ? (
            <>
              <UiText size={typeScale.small.size} color="tx3">
                {invest.operator}
              </UiText>
              <UiText size={typeScale.small.size} weight={700} color="tx2">
                {invest.equationText}
              </UiText>
            </>
          ) : null}
          {adjustment ? (
            <>
              <UiText size={typeScale.small.size} color="tx3">
                {adjustment.operator}
              </UiText>
              <UiText size={typeScale.small.size} weight={700} color="acc">
                {adjustment.equationText}
              </UiText>
            </>
          ) : null}
        </>
      ) : (
        <>
          <UiText size={typeScale.small.size} color="tx2">
            {opening.fallbackText}
          </UiText>
          {loan ? (
            <>
              <UiText size={typeScale.small.size} color="tx3">
                ·
              </UiText>
              <UiText size={typeScale.small.size} weight={700} color="tx2">
                {loan.mobileText}
              </UiText>
            </>
          ) : null}
          {invest ? (
            <>
              <UiText size={typeScale.small.size} color="tx3">
                ·
              </UiText>
              <UiText size={typeScale.small.size} weight={700} color="tx2">
                {invest.mobileText}
              </UiText>
            </>
          ) : null}
          {adjustment ? (
            <>
              <UiText size={typeScale.small.size} color="tx3">
                ·
              </UiText>
              <UiText size={typeScale.small.size} weight={700} color="acc">
                {adjustment.mobileText}
              </UiText>
            </>
          ) : null}
        </>
      )}
    </>
  );
}

/** Khối tổng kết tháng của desktop (phương án 4B). */
export function DesktopSummary({
  data,
  month,
  nowMonth,
  firstCheckpointAt,
  compact = false,
  onCheckpoint,
  hideBalance,
  onToggleHideBalance,
}: SummaryDataProps & {
  compact?: boolean | undefined;
  onCheckpoint: () => void;
  hideBalance: boolean;
  onToggleHideBalance: () => void;
}) {
  const { palette } = useJarsUi();
  const model = useSummaryModel({ data, month, nowMonth, firstCheckpointAt });
  const netPillBg =
    model.netTone === "inc"
      ? mixHex(palette.inc, palette.s1, 0.14)
      : model.netTone === "exp"
        ? mixHex(palette.exp, palette.s1, 0.14)
        : palette.s2;
  return (
    <View
      accessibilityLabel="Tổng kết tháng"
      style={{
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        borderRadius: radius["2xl"],
        paddingVertical: compact ? 14 : 18,
        paddingHorizontal: compact ? spacing[4] : spacing[5],
        gap: compact ? spacing[3] : spacing[4],
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[4],
          flexWrap: "wrap",
        }}
      >
        <View style={{ flexShrink: 1, minWidth: 240, gap: spacing[1] }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[2],
              flexWrap: "wrap",
            }}
          >
            <UiText size={fontSize.small} weight={600} color="tx2">
              {model.headlineLabel}
            </UiText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hideBalance ? "Hiện số dư" : "Ẩn số dư"}
              accessibilityState={{ selected: hideBalance }}
              onPress={onToggleHideBalance}
              style={({
                pressed,
                hovered,
              }: {
                pressed: boolean;
                hovered?: boolean;
              }) => ({
                width: 44,
                height: 32,
                borderRadius: radius.button,
                backgroundColor:
                  pressed || hovered ? palette.s2 : "transparent",
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <UiIcon
                name={hideBalance ? "visibility_off" : "visibility"}
                size={19}
                color="tx3"
              />
            </Pressable>
            {model.projectedBadge ? (
              <ProjectedPill
                text={model.projectedBadge}
                size={typeScale.caption.size}
              />
            ) : null}
            {model.showNetPill ? (
              <View
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                  borderRadius: radius.full,
                  backgroundColor: netPillBg,
                }}
              >
                <UiText
                  size={typeScale.small.size}
                  weight={700}
                  color={model.netTone}
                >
                  Thu − Chi: {model.netText}
                </UiText>
              </View>
            ) : null}
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[3],
              flexWrap: "wrap",
            }}
          >
            <UiText
              accessibilityLabel={
                hideBalance ? "Số dư đang ẩn" : model.headlineFullText
              }
              size={compact ? 24 : 31}
              lineHeight={compact ? 30 : 36}
              weight={700}
              color={model.headlineTone}
              letterSpacing={-0.4}
              numberOfLines={1}
            >
              {maskBalanceText(model.headlineNumberText, hideBalance)}
              <UiText
                size={compact ? typeScale.bodyLg.size : 19}
                weight={700}
                color="tx3"
              >
                {" "}
                ₫
              </UiText>
            </UiText>
            {model.canCheckpoint ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Chốt số dư"
                aria-haspopup="dialog"
                onPress={onCheckpoint}
                style={({
                  pressed,
                  hovered,
                }: {
                  pressed: boolean;
                  hovered?: boolean;
                }) => ({
                  minHeight: dim.touch,
                  paddingHorizontal: spacing[3],
                  borderRadius: radius.button,
                  borderWidth: 1,
                  borderColor: palette.bd,
                  backgroundColor:
                    pressed || hovered ? palette.s2 : "transparent",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[2],
                })}
              >
                <UiIcon name="task_alt" size={16} color="acc" />
                <UiText size={typeScale.label.size} weight={700} color="acc">
                  Chốt số dư
                </UiText>
              </Pressable>
            ) : null}
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: spacing[3], flexShrink: 0 }}>
          <StatTile
            icon="south_west"
            tone="inc"
            label={model.incomeCountLabel}
            value={model.incomeText}
            compact={compact}
          />
          <StatTile
            icon="north_east"
            tone="exp"
            label={model.expenseCountLabel}
            value={model.expenseText}
            compact={compact}
          />
        </View>
      </View>
      <View
        style={{
          backgroundColor: palette.s2,
          borderRadius: radius.md,
          paddingVertical: 9,
          paddingHorizontal: 14,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[3],
          flexWrap: "wrap",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 7,
            flexWrap: "wrap",
            flex: 1,
            minWidth: 240,
          }}
        >
          <DesktopEquation model={model} hideBalance={hideBalance} />
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing[2],
            flexShrink: 0,
          }}
        >
          <UiText
            size={typeScale.small.size}
            weight={700}
            color={model.desktopSpentTone}
          >
            {model.desktopSpentLabel}
          </UiText>
          <DualToneBar
            trackTone={model.barTrackTone}
            fillPct={model.barFillPct}
            height={6}
            width={compact ? 104 : 140}
          />
        </View>
      </View>
    </View>
  );
}
