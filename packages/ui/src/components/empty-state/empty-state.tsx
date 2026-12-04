import { type StyleProp, View, type ViewStyle } from "react-native";
import { type ResolvedTheme, spacing, typeScale } from "../../tokens";
import { Button } from "../button/button";
import type { FontFamilyProp } from "../shared/font-family";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import {
  type EmptyStateTone,
  resolveEmptyStateTone,
} from "./empty-state-logic";

export interface EmptyStateProps {
  /** Tên Material Symbols snake_case (mặc định `savings`). */
  icon?: string | undefined;
  /** Sắc thái hiển thị: `default` (accent) hoặc `error` (màu lỗi + role alert). */
  tone?: EmptyStateTone | undefined;
  title: string;
  description?: string | undefined;
  actionLabel?: string | undefined;
  /** Tên Material Symbols snake_case cho nút hành động (vd `add`). */
  actionIcon?: string | undefined;
  onAction?: (() => void) | undefined;
  theme?: ResolvedTheme | undefined;
  fontFamily?: FontFamilyProp | undefined;
  /** Style bổ sung cho khung ngoài (thay cho `className` cũ). */
  style?: StyleProp<ViewStyle> | undefined;
}

/** Trạng thái rỗng theo `TrangThai.dc.html`: icon lớn, tiêu đề, mô tả, nút tuỳ chọn. */
export function EmptyState({
  icon = "savings",
  tone = "default",
  title,
  description,
  actionLabel,
  actionIcon,
  onAction,
  theme,
  fontFamily,
  style,
}: EmptyStateProps) {
  const { palette } = useJarsUi({ theme, fontFamily });
  const { iconColor, accessibilityRole } = resolveEmptyStateTone(tone);

  return (
    <View
      accessibilityRole={accessibilityRole}
      style={[
        {
          alignItems: "center",
          justifyContent: "center",
          padding: spacing[6],
          gap: spacing[3],
        },
        style,
      ]}
    >
      <View
        style={{
          width: 88,
          height: 88,
          borderRadius: 28,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: palette.bd,
          backgroundColor: palette.s1,
        }}
      >
        <UiIcon name={icon} size={44} color={iconColor} theme={theme} />
      </View>

      <UiText
        accessibilityRole="header"
        size={typeScale.title.size}
        lineHeight={typeScale.title.lineHeight}
        weight={700}
        align="center"
        theme={theme}
        fontFamily={fontFamily}
      >
        {title}
      </UiText>

      {description ? (
        <UiText
          size={typeScale.body.size}
          lineHeight={typeScale.body.lineHeight}
          color="tx2"
          align="center"
          style={{ maxWidth: 280 }}
          theme={theme}
          fontFamily={fontFamily}
        >
          {description}
        </UiText>
      ) : null}

      {actionLabel && onAction ? (
        <View style={{ marginTop: spacing[2] }}>
          <Button
            label={actionLabel}
            variant="primary"
            iconName={actionIcon}
            onPress={onAction}
            theme={theme}
            fontFamily={fontFamily}
          />
        </View>
      ) : null}
    </View>
  );
}
