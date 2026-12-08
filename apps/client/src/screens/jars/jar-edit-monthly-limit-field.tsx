import { Input, Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { digitsFromText, groupDigits } from "../transaction-form/panel-logic";
import { shortVnd, tint } from "./jar-shared";

export function parseOptionalMonthlyLimit(raw: string): number | null {
  const digits = digitsFromText(raw);
  if (digits === "0") return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Ô nhập giới hạn chi tháng (tuỳ chọn) cho hũ chi tiêu. */
export function JarEditMonthlyLimitField({
  digits,
  suggestedLimit,
  onChangeDigits,
}: {
  digits: string;
  suggestedLimit: number | null;
  onChangeDigits: (next: string) => void;
}) {
  const { palette } = useJarsUi();
  const formatted = groupDigits(digits);
  const hasValue = digits !== "0" && digits !== "";

  return (
    <View
      style={{
        padding: 14,
        borderRadius: 18,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 10,
      }}
    >
      <Input
        label="Giới hạn chi tháng (₫, tuỳ chọn)"
        value={formatted}
        onChangeText={(text) => onChangeDigits(digitsFromText(text))}
        placeholder="Không giới hạn"
        keyboardType="numeric"
      />
      <UiText size={12} weight={600} color="tx3">
        Chỉ tính chi hằng ngày, không tính khoản cố định đã đánh dấu.
      </UiText>
      {(suggestedLimit && suggestedLimit > 0) || hasValue ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {suggestedLimit && suggestedLimit > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onChangeDigits(String(suggestedLimit))}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: tint(palette.acc, 0.14),
                borderWidth: 1,
                borderColor: tint(palette.acc, 0.35),
              }}
            >
              <UiText size={12} weight={700} color="acc">
                {`Gợi ý ${shortVnd(suggestedLimit)}`}
              </UiText>
            </Pressable>
          ) : null}
          {hasValue ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onChangeDigits("0")}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: palette.s2,
                borderWidth: 1,
                borderColor: palette.bd,
              }}
            >
              <UiText size={12} weight={700} color="tx2">
                Bỏ giới hạn
              </UiText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
