import {
  INVESTMENT_PRODUCT_LABEL,
  INVESTMENT_PROVIDER_LABEL,
} from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { mixHex } from "../jars/jar-shared";
import {
  formatChiQty,
  formatShopRadioPrice,
  PRODUCT_ICON,
  PRODUCTS,
  PROVIDERS,
  pickQuoteForPosition,
  SILVER_PRODUCTS,
  SILVER_SPECS,
  type SilverProduct,
  vnd,
} from "./investments-logic";
import type { InvestmentFormController } from "./use-investment-form";

export function InvestmentFormDesktopShops({
  f,
}: {
  f: InvestmentFormController;
}) {
  const { palette } = useJarsUi();
  const productNote = (product: (typeof PRODUCTS)[number]) => {
    if (f.mode === "ban" || f.isEdit) {
      const held =
        f.positions.find(
          (pos) => pos.product === product && pos.provider === f.provider,
        )?.heldMilli ?? 0;
      return held > 0 ? `đang giữ ${formatChiQty(held)} chỉ` : "chưa có";
    }
    const quote = pickQuoteForPosition(
      f.quotes,
      f.positions,
      f.provider,
      product,
    );
    return quote ? `bán ra ${vnd(quote.sell)}` : "chưa có giá";
  };
  const shopHint = f.isEdit
    ? f.asset === "silver"
      ? "Không đổi quy cách hoặc hãng khi sửa — muốn đổi thì xoá rồi ghi lại."
      : "Không đổi tiệm khi sửa — muốn đổi thì xoá rồi ghi lại."
    : f.mode === "ban"
      ? "Bán ở tiệm/hãng nào thì vị thế đó giảm. Giá = giá mua vào."
      : "Giá điền sẵn theo tiệm/hãng chọn. Vị thế được tính riêng.";

  if (f.asset === "silver") {
    return (
      <View
        style={{
          padding: 20,
          borderRadius: 22,
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
          gap: 12,
        }}
      >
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
          style={{ flexDirection: "row", gap: 8 }}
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
                  paddingHorizontal: 6,
                  borderRadius: 14,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? palette.acc : palette.bd,
                  backgroundColor: on
                    ? mixHex(palette.acc, palette.s1, 0.08)
                    : palette.s1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  opacity: off ? 0.4 : 1,
                }}
              >
                <UiText size={11} weight={700} color="tx3" numberOfLines={1}>
                  {spec.kindLabel}
                </UiText>
                <UiText
                  size={14}
                  weight={700}
                  color={on ? "tx" : "tx2"}
                  numberOfLines={1}
                >
                  {spec.sizeLabel}
                </UiText>
              </Pressable>
            );
          })}
        </View>
        <UiText
          size={12}
          weight={700}
          color="tx3"
          uppercase
          letterSpacing={0.5}
          style={{ marginTop: 4 }}
        >
          Hãng định giá
        </UiText>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Hãng"
          style={{ flexDirection: "row", gap: 10 }}
        >
          {f.silverShops.map((shop) => (
            <Pressable
              key={shop.provider}
              accessibilityRole="radio"
              accessibilityLabel={`${shop.fullName}: ${shop.desktopNote}`}
              accessibilityState={{
                checked: shop.selected,
                disabled: shop.disabled,
              }}
              disabled={shop.disabled}
              onPress={() => f.handleProviderSelect(shop.provider)}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 72,
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 14,
                borderWidth: shop.selected ? 2 : 1,
                borderColor: shop.selected ? palette.acc : palette.bd,
                backgroundColor: shop.selected
                  ? mixHex(palette.acc, palette.s1, 0.08)
                  : palette.s2,
                justifyContent: "center",
                gap: 2,
                opacity: shop.disabled ? 0.45 : 1,
              }}
            >
              <UiText size={14} weight={700} numberOfLines={1}>
                {shop.fullName}
              </UiText>
              <UiText size={11} weight={700} color="tx3" numberOfLines={2}>
                {shop.desktopNote}
              </UiText>
            </Pressable>
          ))}
        </View>
        <UiText size={11} weight={600} color="tx3">
          {shopHint}
        </UiText>
      </View>
    );
  }
  return (
    <View
      style={{
        padding: 20,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 12,
      }}
    >
      <UiText size={12} weight={700} color="tx3" uppercase letterSpacing={0.5}>
        Sản phẩm
      </UiText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Sản phẩm"
        style={{ flexDirection: "row", gap: 10 }}
      >
        {PRODUCTS.map((product) => {
          const on = product === f.product;
          return (
            <Pressable
              key={product}
              accessibilityRole="radio"
              accessibilityLabel={INVESTMENT_PRODUCT_LABEL[product]}
              accessibilityState={{ checked: on, disabled: f.isEdit }}
              disabled={f.isEdit}
              onPress={() => f.handleProductSelect(product)}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 56,
                paddingVertical: 8,
                paddingHorizontal: 14,
                borderRadius: 14,
                borderWidth: on ? 2 : 1,
                borderColor: on ? palette.acc : palette.bd,
                backgroundColor: on
                  ? mixHex(palette.acc, palette.s1, 0.08)
                  : palette.s1,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                opacity: f.isEdit && !on ? 0.45 : 1,
              }}
            >
              <UiIcon
                name={PRODUCT_ICON[product]}
                size={22}
                color={palette.gold}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <UiText size={15} weight={700} numberOfLines={1}>
                  {INVESTMENT_PRODUCT_LABEL[product]}
                </UiText>
                <UiText size={12} weight={700} color="tx3" numberOfLines={1}>
                  {productNote(product)}
                </UiText>
              </View>
            </Pressable>
          );
        })}
      </View>
      <UiText
        size={12}
        weight={700}
        color="tx3"
        uppercase
        letterSpacing={0.5}
        style={{ marginTop: 4 }}
      >
        Tiệm định giá
      </UiText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Tiệm"
        style={{ flexDirection: "row", gap: 10 }}
      >
        {PROVIDERS.map((provider) => {
          const on = provider === f.provider;
          const off = f.isEdit && !on;
          const quote = pickQuoteForPosition(
            f.quotes,
            f.positions,
            provider,
            f.product,
          );
          return (
            <Pressable
              key={provider}
              accessibilityRole="radio"
              accessibilityLabel={INVESTMENT_PROVIDER_LABEL[provider]}
              accessibilityState={{ checked: on, disabled: off }}
              disabled={off || f.isEdit}
              onPress={() => f.handleProviderSelect(provider)}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 72,
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 14,
                borderWidth: on ? 2 : 1,
                borderColor: on ? palette.acc : palette.bd,
                backgroundColor: on
                  ? mixHex(palette.acc, palette.s1, 0.08)
                  : palette.s2,
                justifyContent: "center",
                gap: 2,
                opacity: off ? 0.45 : 1,
              }}
            >
              <UiText size={14} weight={700} numberOfLines={2}>
                {INVESTMENT_PROVIDER_LABEL[provider]}
              </UiText>
              <UiText size={11} weight={700} color="tx3" numberOfLines={2}>
                {formatShopRadioPrice(f.mode, quote)}
              </UiText>
            </Pressable>
          );
        })}
      </View>
      <UiText size={11} weight={600} color="tx3">
        {shopHint}
      </UiText>
    </View>
  );
}
