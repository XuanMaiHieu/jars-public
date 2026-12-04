import { View } from "react-native";
import { dim, fontSize, shape } from "../shared/metrics";
import { Pressable } from "../shared/pressable";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import {
  applyKeypadKey,
  KEYPAD_KEYS,
  KEYPAD_MAX_LENGTH,
  type KeypadKey,
} from "./keypad-logic";

export interface NumericKeypadProps {
  /** Chuỗi chữ số thô, vd "28000" ("0" = rỗng). */
  value: string;
  /** Nhận chuỗi chữ số thô mới; người gọi `parseVndInput` để lấy số nguyên VND. */
  onChange: (next: string) => void;
  maxLength?: number;
  disabled?: boolean;
  backspaceLabel?: string;
}

const ROWS: readonly (readonly KeypadKey[])[] = [
  KEYPAD_KEYS.slice(0, 3),
  KEYPAD_KEYS.slice(3, 6),
  KEYPAD_KEYS.slice(6, 9),
  KEYPAD_KEYS.slice(9, 12),
];

/** Bàn phím số 3×4: 1–9, 000, 0, xoá lùi (canvas ThemGiaoDich). */
export function NumericKeypad({
  value,
  onChange,
  maxLength = KEYPAD_MAX_LENGTH,
  disabled = false,
  backspaceLabel = "Xoá một số",
}: NumericKeypadProps) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="none"
      accessibilityLabel="Bàn phím số"
      style={{ gap: dim.keypadGap }}
    >
      {ROWS.map((row) => (
        <View
          key={row.join("-")}
          style={{ flexDirection: "row", gap: dim.keypadGap }}
        >
          {row.map((key) => (
            <Pressable
              key={key}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={key === "backspace" ? backspaceLabel : key}
              accessibilityState={{ disabled }}
              onPress={() => onChange(applyKeypadKey(value, key, maxLength))}
              style={({ pressed }) => ({
                flex: 1,
                height: dim.keypadKey,
                borderRadius: shape.button,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: pressed ? palette.s3 : palette.s2,
                opacity: disabled ? 0.5 : 1,
              })}
            >
              {key === "backspace" ? (
                <UiIcon name="backspace" size={fontSize.keypad} color="tx" />
              ) : (
                <UiText size={fontSize.keypad} weight={700}>
                  {key}
                </UiText>
              )}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}
