import { radius, spacing, typeScale } from "@jars/ui";
import {
  balanceFontSize,
  dim,
  Pressable,
  type SyncStatus,
  statFontSize,
  syncStatusMeta,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import { mixHex } from "../transaction-form/color-logic";
import { maskBalanceText, maskOpeningText } from "./hide-balance-logic";
import {
  DualToneBar,
  ProjectedPill,
  type SummaryDataProps,
  useSummaryModel,
} from "./month-summary-shared-parts";

/** Thẻ tổng kết tháng đầu trang mobile (phương án 4B). */
export function MobileMonthSummary({
  data,
  month,
  nowMonth,
  firstCheckpointAt,
  syncStatus,
  syncLabel,
  onCheckpoint,
  onLayout,
  hideBalance,
  onToggleHideBalance,
}: SummaryDataProps & {
  syncStatus: SyncStatus;
  syncLabel?: string | undefined;
  onCheckpoint: () => void;
  onLayout?: ((height: number) => void) | undefined;
  hideBalance: boolean;
  onToggleHideBalance: () => void;
}) {
  const { palette } = useJarsUi();
  const model = useSummaryModel({ data, month, nowMonth, firstCheckpointAt });
  const sync = syncStatusMeta(syncStatus);
  const balSize = Math.min(28, balanceFontSize(model.headlineFullText.length));
  const statSize = (text: string) => Math.min(15, statFontSize(text.length));
  const { opening, adjustment, loan, invest } = model;
  return (
    <View
      style={{ paddingBottom: 14 }}
      onLayout={(e) => onLayout?.(e.nativeEvent.layout.height)}
    >
      <View
        accessibilityLabel="Tổng kết tháng"
        style={{
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
          borderRadius: radius["2xl"],
          padding: 15,
          gap: 11,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: spacing[2],
          }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing[2],
                flexWrap: "wrap",
              }}
            >
              <UiText size={typeScale.small.size} weight={600} color="tx2">
                {model.headlineLabel}
              </UiText>
              <View
                accessible
                accessibilityLabel={syncLabel ?? sync.label}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[1],
                }}
              >
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: radius.full,
                    backgroundColor: palette[sync.dot],
                  }}
                />
                {syncStatus === "error" || syncStatus === "offline" ? (
                  <UiText
                    size={typeScale.caption.size}
                    weight={600}
                    color={syncStatus === "error" ? "err" : "tx3"}
                  >
                    {syncLabel ?? sync.label}
                  </UiText>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={hideBalance ? "Hiện số dư" : "Ẩn số dư"}
                accessibilityState={{ selected: hideBalance }}
                onPress={onToggleHideBalance}
                style={({ pressed }) => ({
                  width: 44,
                  height: 32,
                  borderRadius: radius.button,
                  backgroundColor: pressed ? palette.s2 : "transparent",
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
                <ProjectedPill text={model.projectedBadge} size={10} />
              ) : null}
            </View>
            <View style={{ marginTop: 2 }}>
              <UiText
                accessibilityLabel={
                  hideBalance ? "Số dư đang ẩn" : model.headlineFullText
                }
                size={balSize}
                lineHeight={Math.round(balSize * 1.22)}
                weight={700}
                color={model.headlineTone}
                letterSpacing={-0.4}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
              >
                {maskBalanceText(model.headlineNumberText, hideBalance)}
                <UiText
                  size={Math.max(15, Math.round(balSize * 0.62))}
                  weight={700}
                  color="tx3"
                >
                  {" "}
                  ₫
                </UiText>
              </UiText>
            </View>
          </View>
          {model.canCheckpoint ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chốt số dư"
              aria-haspopup="dialog"
              onPress={onCheckpoint}
              style={({ pressed }) => ({
                minWidth: dim.touch,
                minHeight: dim.touch,
                paddingHorizontal: spacing[3],
                borderRadius: radius.button,
                borderWidth: 1,
                borderColor: palette.bd,
                backgroundColor: pressed ? palette.s3 : palette.s2,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                flexShrink: 0,
              })}
            >
              <UiIcon name="task_alt" size={15} color="acc" />
              <UiText size={typeScale.small.size} weight={700} color="acc">
                Chốt
              </UiText>
            </Pressable>
          ) : null}
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            columnGap: spacing[2],
            rowGap: 3,
            flexWrap: "wrap",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              flexShrink: 1,
              minWidth: 0,
            }}
          >
            <UiIcon name={opening.icon} size={14} color="tx3" />
            {opening.hasAmount ? (
              <UiText size={typeScale.small.size} color="tx3" numberOfLines={1}>
                {opening.label}:{" "}
                <UiText
                  size={typeScale.small.size}
                  weight={700}
                  color={opening.valueTone === "err" ? "err" : "tx2"}
                >
                  {maskOpeningText(opening.valueText, hideBalance)}
                </UiText>
              </UiText>
            ) : (
              <UiText size={typeScale.small.size} color="tx3" numberOfLines={1}>
                {opening.fallbackText}
              </UiText>
            )}
          </View>
          {loan || invest || adjustment ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing[2],
                flexShrink: 0,
                flexWrap: "wrap",
              }}
            >
              {loan ? (
                <UiText size={typeScale.small.size} color="tx3">
                  {loan.mobileText}
                </UiText>
              ) : null}
              {invest ? (
                <UiText size={typeScale.small.size} color="tx3">
                  {invest.mobileText}
                </UiText>
              ) : null}
              {adjustment ? (
                <UiText size={typeScale.small.size} weight={600} color="acc">
                  {adjustment.mobileText}
                </UiText>
              ) : null}
            </View>
          ) : null}
        </View>

        <View
          style={{
            backgroundColor: palette.s2,
            borderRadius: radius.lg,
            paddingVertical: 11,
            paddingHorizontal: spacing[3],
            gap: 9,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing[2],
            }}
          >
            <UiText size={typeScale.small.size} weight={600} color="tx2">
              Thu − Chi tháng
            </UiText>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing[2],
              }}
            >
              <UiText
                size={15}
                weight={700}
                color={model.netTone}
                numberOfLines={1}
              >
                {model.netText}
              </UiText>
              {model.spentBadgeText !== null ? (
                <View
                  style={{
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    borderRadius: radius.full,
                    backgroundColor:
                      model.spentPct > 0
                        ? mixHex(palette.exp, palette.s2, 0.16)
                        : palette.s3,
                  }}
                >
                  <UiText
                    size={typeScale.caption.size}
                    weight={700}
                    color={model.spentPct > 0 ? "exp" : "tx3"}
                  >
                    {model.spentBadgeText}
                  </UiText>
                </View>
              ) : null}
            </View>
          </View>
          <DualToneBar
            trackTone={model.barTrackTone}
            fillPct={model.barFillPct}
            height={6}
          />
          <View
            style={{
              flexDirection: "row",
              borderTopWidth: 1,
              borderTopColor: palette.bd,
              paddingTop: spacing[2],
            }}
          >
            <View style={{ flex: 1, minWidth: 0, paddingRight: spacing[2] }}>
              <UiText
                size={typeScale.caption.size}
                weight={700}
                color="tx3"
                numberOfLines={1}
              >
                {model.mobileIncomeCountLabel}
              </UiText>
              <UiText
                size={statSize(model.incomeText)}
                lineHeight={20}
                weight={700}
                color="inc"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={{ marginTop: 2 }}
              >
                {model.incomeText}
              </UiText>
            </View>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                paddingLeft: 10,
                borderLeftWidth: 1,
                borderLeftColor: palette.bd,
              }}
            >
              <UiText
                size={typeScale.caption.size}
                weight={700}
                color="tx3"
                numberOfLines={1}
              >
                {model.mobileExpenseCountLabel}
              </UiText>
              <UiText
                size={statSize(model.expenseText)}
                lineHeight={20}
                weight={700}
                color="exp"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={{ marginTop: 2 }}
              >
                {model.expenseText}
              </UiText>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}
