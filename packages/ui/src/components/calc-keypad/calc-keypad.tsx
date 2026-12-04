import { View } from "react-native";
import { radius } from "../../tokens";
import { dim } from "../shared/metrics";
import { Pressable } from "../shared/pressable";
import { useJarsUi } from "../shared/ui-context";
import { UiIcon } from "../shared/ui-icon";
import { UiText } from "../shared/ui-text";
import { CALC_KEY_LAYOUT } from "./calc-layout";
import { CALC_OP_SYMBOL, type CalcKey } from "./calc-logic";

export interface CalcKeypadProps {
  onKey: (key: CalcKey) => void;
  /** Nhấn `=`: gộp biểu thức thành kết quả. */
  onEquals: () => void;
  onSave: () => void;
  /** Tắt phím `=` (chưa có phép tính hoặc kết quả không hợp lệ). */
  equalsDisabled: boolean;
  saveLabel?: string;
  saving?: boolean;
  disabled?: boolean;
  keyHeight?: number;
  /** Khoảng chừa dưới đáy (vd inset thanh điều hướng). */
  bottomInset?: number;
}

/**
 * Tấm bàn phím tính dính đáy màn (canvas V2Form): bo góc trên, bàn phím 4×4
 * và hàng [Lưu (3 cột) | = (1 cột)].
 */
export function CalcKeypad({
  onKey,
  onEquals,
  onSave,
  equalsDisabled,
  saveLabel = "Lưu",
  saving = false,
  disabled = false,
  keyHeight = dim.keypadKey,
  bottomInset = 0,
}: CalcKeypadProps) {
  const { palette } = useJarsUi();
  const rows = [0, 1, 2, 3].map((r) => CALC_KEY_LAYOUT.slice(r * 4, r * 4 + 4));
  return (
    <View
      style={{
        paddingTop: 12,
        paddingHorizontal: 12,
        paddingBottom: 16 + bottomInset,
        borderTopLeftRadius: radius["2xl"],
        borderTopRightRadius: radius["2xl"],
        backgroundColor: palette.s1,
        borderTopWidth: 1,
        borderColor: palette.bd,
        gap: 8,
      }}
    >
      <View
        accessibilityRole="none"
        accessibilityLabel="Bàn phím tính"
        style={{ gap: dim.keypadGap }}
      >
        {rows.map((row) => (
          <View
            key={row.map((k) => k.key).join("")}
            style={{ flexDirection: "row", gap: dim.keypadGap }}
          >
            {row.map((def) => {
              const isOp = def.kind === "op" || def.kind === "equals";
              const eqOff = def.kind === "equals" && equalsDisabled;
              return (
                <Pressable
                  key={def.key}
                  disabled={disabled || eqOff}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: disabled || eqOff }}
                  accessibilityLabel={
                    def.kind === "op"
                      ? def.label
                      : def.kind === "equals"
                        ? "Bằng, tính kết quả"
                        : def.key
                  }
                  onPress={() =>
                    def.kind === "equals" ? onEquals() : onKey(def.key)
                  }
                  style={({ pressed }) => ({
                    flex: 1,
                    height: keyHeight,
                    borderRadius: radius.button,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: pressed
                      ? palette.bd
                      : isOp
                        ? palette.s3
                        : palette.s2,
                    opacity: disabled ? 0.5 : eqOff ? 0.45 : 1,
                  })}
                >
                  {def.kind === "equals" ? (
                    <UiText size={26} weight={700} color="acc">
                      =
                    </UiText>
                  ) : def.kind === "op" ? (
                    <UiText size={26} weight={700} color="acc">
                      {CALC_OP_SYMBOL[def.key]}
                    </UiText>
                  ) : (
                    <UiText size={22} weight={700}>
                      {def.key}
                    </UiText>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: dim.keypadGap }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saveLabel}
          accessibilityState={{ disabled: disabled || saving, busy: saving }}
          disabled={disabled || saving}
          onPress={onSave}
          style={({ pressed }) => ({
            flex: 3,
            height: 54,
            borderRadius: radius.lg,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            backgroundColor: palette.acc,
            opacity: pressed || saving ? 0.8 : 1,
          })}
        >
          <UiIcon name="check" size={22} color="accTx" />
          <UiText size={17} weight={700} color="accTx">
            {saving ? "Đang lưu…" : saveLabel}
          </UiText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Xoá một ký tự"
          disabled={disabled}
          onPress={() => onKey("backspace")}
          style={({ pressed }) => ({
            flex: 1,
            height: 54,
            borderRadius: radius.lg,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? palette.bd : palette.s2,
            opacity: disabled ? 0.5 : 1,
          })}
        >
          <UiIcon name="backspace" size={22} color="tx" />
        </Pressable>
      </View>
    </View>
  );
}
