import type { InvestmentOverview } from "@jars/core";
import {
  EmptyState,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import type { PriceResult } from "../../data/price-api";
import type { OverviewHeroModel } from "./investments-logic";
import { PositionMobileCard } from "./investments-parts";

/** Danh sách vị thế (Vàng / Bạc) hoặc trạng thái rỗng trên mobile. */
export function InvestmentsMobilePositionsSection({
  overview,
  heroModel,
  quotes,
  onOpenForm,
  onOpenDetail,
}: {
  overview: InvestmentOverview;
  heroModel: OverviewHeroModel | null;
  quotes: readonly PriceResult[];
  onOpenForm: (mode: "mua" | "ban") => void;
  onOpenDetail: (id: string) => void;
}) {
  if (overview.positions.length === 0) {
    return (
      <EmptyState
        icon="trending_up"
        title="Chưa có vị thế nào"
        description="Ghi lần mua vàng hoặc bạc đầu tiên để theo dõi giá trị theo ngày và lãi/lỗ."
        actionLabel="Mua"
        actionIcon="add"
        onAction={() => onOpenForm("mua")}
      />
    );
  }

  const groups = (
    [
      {
        key: "gold",
        title: "Vàng",
        rows: overview.positions.filter((p) => p.asset === "gold"),
        plText: heroModel?.goldPlText ?? null,
        plColor: heroModel?.goldPlColor ?? "tx3",
      },
      {
        key: "silver",
        title: "Bạc",
        rows: overview.positions.filter((p) => p.asset === "silver"),
        plText: heroModel?.silverPlText ?? null,
        plColor: heroModel?.silverPlColor ?? "tx3",
      },
    ] as const
  ).filter((g) => g.rows.length > 0);

  return (
    <>
      {groups.map((g) => (
        <View key={g.key} style={{ gap: 8 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              paddingTop: 6,
              paddingHorizontal: 2,
            }}
          >
            <UiText
              size={13}
              weight={700}
              color="tx3"
              uppercase
              letterSpacing={0.5}
            >
              {`${g.title} · ${g.rows.length} vị thế`}
            </UiText>
            {g.plText !== null ? (
              <UiText size={12} weight={700} color={g.plColor}>
                {g.plText}
              </UiText>
            ) : null}
          </View>
          {g.rows.map((pos) => (
            <PositionMobileCard
              key={pos.id}
              position={pos}
              quotes={quotes}
              onPress={() => onOpenDetail(pos.id)}
            />
          ))}
        </View>
      ))}
    </>
  );
}

/** Thanh nút Mua / Bán cố định dưới đáy màn Đầu tư mobile. */
export function InvestmentsMobileTradeBar({
  padLeft,
  canSell,
  onOpenForm,
}: {
  padLeft: number;
  canSell: boolean;
  onOpenForm: (mode: "mua" | "ban") => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        paddingHorizontal: padLeft,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: palette.bd,
        backgroundColor: palette.bg,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mua"
        onPress={() => onOpenForm("mua")}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 48,
          borderRadius: 14,
          backgroundColor: palette.acc,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          opacity: pressed ? 0.88 : 1,
        })}
      >
        <UiIcon name="add" size={20} color="accTx" />
        <UiText size={15} weight={700} color="accTx">
          Mua
        </UiText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Bán vàng"
        accessibilityState={{ disabled: !canSell }}
        disabled={!canSell}
        onPress={() => onOpenForm("ban")}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 48,
          borderRadius: 14,
          backgroundColor: pressed ? palette.s2 : palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          opacity: canSell ? 1 : 0.45,
        })}
      >
        <UiIcon name="remove" size={20} color="tx" />
        <UiText size={15} weight={700}>
          Bán
        </UiText>
      </Pressable>
    </View>
  );
}
