import type { InvestmentAsset } from "@jars/core";
import { Pressable, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { mixHex } from "../jars/jar-shared";
import {
  SILVER_PRODUCTS,
  SILVER_SPECS,
  type SilverProduct,
} from "./investment-silver-logic";
import type { InvestmentFormController } from "./use-investment-form";

/** Tab chuyển Vàng | Bạc trong form Ghi (`V2BacGhi`). */
export function InvestmentAssetSwitch({
  asset,
  onSelect,
}: {
  asset: InvestmentAsset;
  onSelect: (next: InvestmentAsset) => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Loại tài sản"
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 14,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
      }}
    >
      {(
        [
          ["gold", "Vàng"],
          ["silver", "Bạc"],
        ] as const
      ).map(([key, label]) => {
        const on = asset === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(key)}
            style={{
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: on ? palette.s3 : "transparent",
            }}
          >
            <UiText
              size={14}
              weight={700}
              color={on ? "tx" : "tx3"}
              numberOfLines={1}
            >
              {label}
            </UiText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 5 ô quy cách + 3 thẻ hãng cho form bạc mobile (`V2BacGhi`). */
export function InvestmentSilverTargetFields({
  f,
}: {
  f: InvestmentFormController;
}) {
  const { palette } = useJarsUi();

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 8 }}>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
        >
          Quy cách
        </UiText>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Quy cách bạc"
          style={{ flexDirection: "row", gap: 6 }}
        >
          {SILVER_PRODUCTS.map((p: SilverProduct) => {
            const spec = SILVER_SPECS[p];
            const on = p === f.product;
            const off = f.isEdit && !on;
            return (
              <Pressable
                key={p}
                accessibilityRole="radio"
                accessibilityLabel={`Bạc ${spec.kindLabel.toLowerCase()} ${spec.sizeLabel}`}
                accessibilityState={{ checked: on, disabled: off }}
                disabled={off}
                onPress={() => f.handleProductSelect(p)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 56,
                  paddingHorizontal: 2,
                  borderRadius: 12,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? palette.acc : palette.bd,
                  backgroundColor: on
                    ? mixHex(palette.acc, palette.s1, 0.12)
                    : palette.s1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  opacity: off ? 0.4 : 1,
                }}
              >
                <UiText
                  size={11}
                  weight={700}
                  color="tx3"
                  lineHeight={13}
                  numberOfLines={1}
                >
                  {spec.kindLabel}
                </UiText>
                <UiText
                  size={13}
                  weight={700}
                  color={on ? "tx" : "tx2"}
                  lineHeight={16}
                  numberOfLines={1}
                >
                  {spec.sizeLabel}
                </UiText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
        >
          Hãng định giá
        </UiText>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Hãng"
          style={{ flexDirection: "row", gap: 6 }}
        >
          {f.silverShops.map((shop) => (
            <Pressable
              key={shop.provider}
              accessibilityRole="radio"
              accessibilityLabel={`${shop.fullName}: ${shop.note}`}
              accessibilityState={{
                checked: shop.selected,
                disabled: shop.disabled,
              }}
              disabled={shop.disabled}
              onPress={() => f.handleProviderSelect(shop.provider)}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 60,
                padding: 8,
                borderRadius: 14,
                borderWidth: shop.selected ? 2 : 1,
                borderColor: shop.selected ? palette.acc : palette.bd,
                backgroundColor: shop.selected
                  ? mixHex(palette.acc, palette.s1, 0.12)
                  : palette.s1,
                justifyContent: "center",
                gap: 2,
                opacity: shop.disabled ? 0.45 : 1,
              }}
            >
              <UiText size={13} weight={700} lineHeight={16} numberOfLines={1}>
                {shop.shortName}
              </UiText>
              <UiText
                size={11}
                weight={700}
                color="tx3"
                lineHeight={14}
                numberOfLines={1}
              >
                {shop.note}
              </UiText>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
