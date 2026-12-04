import { radius, SCRIM, spacing, typeScale, useReducedMotion } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, View } from "react-native";
import {
  DualToneBar,
  type SummaryDataProps,
  useSummaryModel,
} from "./month-summary-shared-parts";

/**
 * Dải tóm tắt 2 dòng pin dưới header tháng khi cuộn (mobile).
 * Là lớp phủ `absolute` nên bật/tắt không làm đổi chiều cao danh sách.
 */
export function MobilePinnedSummary({
  visible,
  data,
  month,
  nowMonth,
  firstCheckpointAt,
  onPressTop,
  hideBalance,
  onToggleHideBalance,
}: SummaryDataProps & {
  visible: boolean;
  onPressTop: () => void;
  hideBalance: boolean;
  onToggleHideBalance: () => void;
}) {
  const { palette } = useJarsUi();
  const model = useSummaryModel({ data, month, nowMonth, firstCheckpointAt });
  const anim = useRef(new Animated.Value(visible ? 1 : 0));
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const val = anim.current;
    if (reducedMotion) {
      val.setValue(visible ? 1 : 0);
      return;
    }
    const run = Animated.timing(val, {
      toValue: visible ? 1 : 0,
      duration: visible ? 180 : 140,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start();
    return () => run.stop();
  }, [visible, reducedMotion]);

  const translateY = anim.current.interpolate({
    inputRange: [0, 1],
    outputRange: [-8, 0],
  });

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      aria-hidden={!visible}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 10,
        backgroundColor: palette.bg,
        paddingHorizontal: spacing[3],
        paddingTop: 2,
        paddingBottom: 6,
        opacity: anim.current,
        transform: [{ translateY }],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tổng kết tháng rút gọn, chạm để về đầu trang"
        onPress={onPressTop}
        style={({ pressed }) => ({
          backgroundColor: pressed ? palette.s3 : palette.s2,
          borderWidth: 1,
          borderColor: palette.bd,
          borderRadius: radius.button,
          paddingVertical: spacing[2],
          paddingHorizontal: spacing[3],
          gap: spacing[1],
          shadowColor: SCRIM,
          shadowOpacity: 0.45,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        })}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: spacing[2],
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              gap: 5,
              flexShrink: 1,
              minWidth: 0,
            }}
          >
            {model.pinnedBalanceText !== null ? (
              <>
                <UiText size={typeScale.caption.size} weight={700} color="tx3">
                  Số dư
                </UiText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={hideBalance ? "Hiện số dư" : "Ẩn số dư"}
                  accessibilityState={{ selected: hideBalance }}
                  onPress={(event) => {
                    event.stopPropagation();
                    onToggleHideBalance();
                  }}
                  style={{
                    width: 44,
                    height: 32,
                    borderRadius: radius.button,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UiIcon
                    name={hideBalance ? "visibility_off" : "visibility"}
                    size={18}
                    color="tx3"
                  />
                </Pressable>
                <UiText
                  accessibilityLabel={
                    hideBalance ? "Số dư đang ẩn" : model.pinnedBalanceText
                  }
                  size={typeScale.body.size}
                  weight={700}
                  color={model.pinnedBalanceTone}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={{ flexShrink: 1 }}
                >
                  {hideBalance ? "••••••" : model.pinnedBalanceText}
                </UiText>
              </>
            ) : (
              <UiText
                size={typeScale.caption.size}
                weight={700}
                color="tx3"
                numberOfLines={1}
              >
                Chưa chốt số dư
              </UiText>
            )}
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              gap: 5,
              flexShrink: 0,
            }}
          >
            <UiText size={typeScale.caption.size} weight={700} color="tx3">
              Thu − Chi
            </UiText>
            <UiText
              size={typeScale.label.size}
              weight={700}
              color={model.netTone}
              numberOfLines={1}
            >
              {model.netText}
            </UiText>
          </View>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing[2],
          }}
        >
          <View style={{ flexShrink: 1, minWidth: 0 }}>
            <UiText
              size={typeScale.caption.size}
              weight={600}
              color="tx2"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              Thu{" "}
              <UiText size={typeScale.caption.size} weight={700} color="inc">
                {model.incomeText}
              </UiText>
              <UiText size={typeScale.caption.size} color="tx3">
                {" · "}
              </UiText>
              Chi{" "}
              <UiText size={typeScale.caption.size} weight={700} color="exp">
                {model.expenseText}
              </UiText>
            </UiText>
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              flexShrink: 0,
            }}
          >
            <DualToneBar
              trackTone={model.barTrackTone}
              fillPct={model.barFillPct}
              height={4}
              width={36}
            />
            {model.spentBadgeText !== null ? (
              <UiText
                size={10}
                weight={700}
                color={model.spentPct > 0 ? "exp" : "tx3"}
              >
                {model.spentBadgeText}
              </UiText>
            ) : null}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}
