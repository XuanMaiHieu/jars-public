import {
  INVESTMENT_PROVIDER_LABEL,
  type InvestmentProduct,
  type InvestmentProvider,
  type InvestmentView,
} from "@jars/core";
import {
  Pressable,
  ResponsiveSheet,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import type { PriceResult } from "../../data/price-api";
import { mixHex } from "../jars/jar-shared";
import { PROVIDERS, pickQuoteForPosition, vnd } from "./investments-logic";

/** Hộp thoại chọn tiệm định giá vàng (Phú Quý / PNJ / BTMC). */
export function InvestmentProviderSheet({
  visible,
  mode,
  product,
  provider,
  quotes,
  positions,
  onSelect,
  onClose,
}: {
  visible: boolean;
  mode: "mua" | "ban";
  product: InvestmentProduct;
  provider: InvestmentProvider;
  quotes: readonly PriceResult[];
  positions: readonly InvestmentView[];
  onSelect: (prov: InvestmentProvider) => void;
  onClose: () => void;
}) {
  const { palette } = useJarsUi();

  return (
    <ResponsiveSheet
      visible={visible}
      onClose={onClose}
      title="Chọn tiệm định giá"
      size="sm"
      contentStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}
    >
      {PROVIDERS.map((prov) => {
        const on = prov === provider;
        const q = pickQuoteForPosition(quotes, positions, prov, product);
        return (
          <Pressable
            key={prov}
            accessibilityRole="radio"
            accessibilityLabel={INVESTMENT_PROVIDER_LABEL[prov]}
            accessibilityState={{ checked: on }}
            onPress={() => onSelect(prov)}
            style={{
              minHeight: 52,
              paddingHorizontal: 14,
              borderRadius: 14,
              borderWidth: on ? 2 : 1,
              borderColor: on ? palette.acc : palette.bd,
              backgroundColor: on
                ? mixHex(palette.acc, palette.s1, 0.08)
                : palette.s2,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <UiText size={15} weight={700}>
              {INVESTMENT_PROVIDER_LABEL[prov]}
            </UiText>
            <UiText size={13} color="tx3">
              {q
                ? mode === "ban"
                  ? `Mua vào ${vnd(q.buy)}`
                  : `Bán ra ${vnd(q.sell)}`
                : "Chưa có giá"}
            </UiText>
          </Pressable>
        );
      })}
    </ResponsiveSheet>
  );
}
