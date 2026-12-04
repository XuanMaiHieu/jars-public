import { View } from "react-native";
import { dim, fontSize, shape } from "../shared/metrics";
import { Pressable } from "../shared/pressable";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import { monthFullLabel, monthNameLabel, monthYearLabel } from "./month-label";

export interface MonthSwitcherProps {
  /** Khoá tháng "YYYY-MM" (giờ VN; người gọi tính bằng `monthOf`/`addMonths` của @jars/core). */
  month: string;
  onPrev: () => void;
  onNext: () => void;
  /** `mobile`: năm nhỏ phía trên + "Tháng 11"; `desktop`: "Tháng 11, 2026" cỡ lớn, nút có viền. */
  variant?: "mobile" | "desktop";
  /** Thu gọn cụm nút chuyển tháng quanh tâm (dùng khi bên cạnh có nút Tìm kiếm). */
  compact?: boolean | undefined;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  prevLabel?: string;
  nextLabel?: string;
}

function NavButton({
  icon,
  label,
  onPress,
  disabled,
  bordered,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  disabled: boolean;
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
        borderRadius: shape.button,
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

/** Chọn tháng: nút trước/sau 44px + nhãn năm/tháng (canvas Thang, Desktop). */
export function MonthSwitcher({
  month,
  onPrev,
  onNext,
  variant = "mobile",
  compact = false,
  prevDisabled = false,
  nextDisabled = false,
  prevLabel = "Tháng trước",
  nextLabel = "Tháng sau",
}: MonthSwitcherProps) {
  const desktop = variant === "desktop";
  const centeredCompact = !desktop && compact;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: desktop
          ? "flex-start"
          : centeredCompact
            ? "center"
            : "space-between",
        gap: desktop ? 8 : centeredCompact ? 10 : 0,
      }}
    >
      <NavButton
        icon="chevron_left"
        label={prevLabel}
        onPress={onPrev}
        disabled={prevDisabled}
        bordered={desktop}
      />
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={monthFullLabel(month)}
        style={{
          alignItems: "center",
          marginHorizontal: desktop ? 8 : centeredCompact ? 4 : 0,
          flexShrink: 1,
        }}
      >
        {desktop ? (
          <UiText size={fontSize.titleDesktop} weight={700} numberOfLines={1}>
            {monthFullLabel(month)}
          </UiText>
        ) : (
          <>
            <UiText
              size={fontSize.overline}
              weight={700}
              color="tx3"
              letterSpacing={0.96}
              uppercase
            >
              {monthYearLabel(month)}
            </UiText>
            <UiText size={fontSize.title} weight={700} numberOfLines={1}>
              {monthNameLabel(month)}
            </UiText>
          </>
        )}
      </View>
      <NavButton
        icon="chevron_right"
        label={nextLabel}
        onPress={onNext}
        disabled={nextDisabled}
        bordered={desktop}
      />
    </View>
  );
}
