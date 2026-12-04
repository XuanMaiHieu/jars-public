import type { InvestmentOverview } from "@jars/core";
import { radius, spacing, typeScale } from "@jars/ui";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { View } from "react-native";
import { useHideBalance } from "../../lib/hide-balance-store";
import { buildHeroCardDisplay } from "./investments-hero-logic";

/** Thẻ Tổng tài sản: desktop = dải ngang hết bề rộng; mobile = thẻ xếp dọc. */
export function TotalAssetsHeroCard({
  overview,
  wide = false,
}: {
  overview: InvestmentOverview;
  wide?: boolean;
}) {
  const { palette } = useJarsUi();
  const { hidden, toggle } = useHideBalance();
  const d = buildHeroCardDisplay(overview, { hidden });
  const numLetterSpacing = hidden ? 2 : -0.4;

  return (
    <View
      accessibilityLabel="Tổng tài sản"
      style={{
        paddingHorizontal: wide ? spacing[5] : spacing[4],
        paddingVertical: wide ? spacing[4] : spacing[3],
        borderRadius: radius.xl,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: spacing[3],
      }}
    >
      <View
        style={{
          flexDirection: wide ? "row" : "column",
          alignItems: wide ? "center" : "stretch",
          gap: wide ? spacing[6] : spacing[3],
        }}
      >
        <View
          style={{
            flexShrink: wide ? 0 : 1,
            minWidth: 0,
            gap: spacing[1],
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing[1],
              minHeight: 32,
            }}
          >
            <UiText
              size={typeScale.small.size}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.7}
            >
              Tổng tài sản
            </UiText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={d.eyeLabel}
              accessibilityState={{ selected: hidden }}
              onPress={toggle}
              style={({ pressed, hovered }) => ({
                width: 44,
                height: 32,
                borderRadius: radius["segment-item"],
                backgroundColor:
                  hidden || pressed || hovered ? palette.s2 : "transparent",
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <UiIcon name={d.eyeIcon} size={19} color="tx3" />
            </Pressable>
          </View>

          <View
            accessibilityLabel={d.totalAriaLabel}
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              gap: spacing[1],
              minHeight: 44,
            }}
          >
            {wide ? (
              <UiText
                size={d.showCurrency ? 38 : 24}
                lineHeight={d.showCurrency ? 44 : 30}
                weight={700}
                color={d.showCurrency ? "tx" : "tx3"}
                letterSpacing={numLetterSpacing}
              >
                {d.totalText}
              </UiText>
            ) : (
              <UiText
                size={d.mobileTotalFontSize}
                lineHeight={
                  d.showCurrency ? Math.round(d.mobileTotalFontSize * 1.24) : 30
                }
                weight={700}
                color={d.showCurrency ? "tx" : "tx3"}
                letterSpacing={numLetterSpacing}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={{ flexShrink: 1 }}
              >
                {d.totalText}
              </UiText>
            )}
            {d.showCurrency ? (
              <UiText size={typeScale.title.size} weight={700} color="tx3">
                ₫
              </UiText>
            ) : null}
          </View>

          {d.investPnlText !== null ? (
            <UiText
              size={typeScale.small.size}
              weight={700}
              color={d.investPnlColor}
            >
              {d.investPnlText}
            </UiText>
          ) : null}
        </View>

        {wide ? (
          <View
            style={{
              flex: 1,
              minWidth: 0,
              flexDirection: "row",
              gap: spacing[3],
            }}
          >
            {d.parts.map((p) => (
              <View
                key={p.key}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: spacing[3],
                  borderRadius: radius.button,
                  backgroundColor: palette.s2,
                  gap: spacing[1],
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing[1],
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 3,
                      backgroundColor: palette[p.dotColor],
                    }}
                  />
                  <UiText
                    size={typeScale.small.size}
                    weight={700}
                    color="tx3"
                    numberOfLines={1}
                  >
                    {p.label}
                  </UiText>
                </View>
                <UiText
                  size={typeScale.bodyLg.size}
                  weight={700}
                  letterSpacing={numLetterSpacing}
                  numberOfLines={1}
                >
                  {p.valueText}
                </UiText>
                {p.plText !== null ? (
                  <UiText
                    size={typeScale.small.size}
                    weight={700}
                    color={p.plColor}
                    numberOfLines={1}
                  >
                    {p.plText}
                  </UiText>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <View style={{ gap: spacing[0] }}>
            {d.parts.map((p, idx) => (
              <View
                key={p.key}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: spacing[2],
                  paddingVertical: spacing[2],
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: palette.bd,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing[1],
                    flexShrink: 0,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 3,
                      backgroundColor: palette[p.dotColor],
                    }}
                  />
                  <UiText size={typeScale.small.size} weight={700} color="tx3">
                    {p.label}
                  </UiText>
                </View>
                <View
                  style={{
                    alignItems: "flex-end",
                    minWidth: 0,
                    flexShrink: 1,
                  }}
                >
                  <UiText
                    size={typeScale.bodyLg.size}
                    weight={700}
                    letterSpacing={numLetterSpacing}
                    align="right"
                    numberOfLines={1}
                  >
                    {p.valueText}
                  </UiText>
                  {p.plText !== null ? (
                    <UiText
                      size={typeScale.small.size}
                      weight={700}
                      color={p.plColor}
                      align="right"
                      numberOfLines={1}
                    >
                      {p.plText}
                    </UiText>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          flexDirection: "row",
          height: 8,
          borderRadius: radius.full,
          overflow: "hidden",
          backgroundColor: palette.s3,
          gap: 2,
        }}
      >
        {d.cashPct > 0 ? (
          <View style={{ flex: d.cashPct, backgroundColor: palette.cash }} />
        ) : null}
        {d.goldPct > 0 ? (
          <View style={{ flex: d.goldPct, backgroundColor: palette.gold }} />
        ) : null}
        {d.silverPct > 0 ? (
          <View
            style={{ flex: d.silverPct, backgroundColor: palette.silver }}
          />
        ) : null}
      </View>
    </View>
  );
}
