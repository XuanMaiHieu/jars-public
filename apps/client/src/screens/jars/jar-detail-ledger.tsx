import type { Category, JarDetail, JarView } from "@jars/core";
import {
  CategoryIcon,
  dim,
  Pressable,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { useMemo } from "react";
import { View } from "react-native";
import { shortVnd, vnd } from "./jar-shared";
import { buildJarLedgerDays, type JarLedgerRow } from "./jars-logic";

export function JarLedgerSection({
  d,
  allJarsById,
  onSelectRow,
}: {
  d: JarDetail;
  allJarsById: ReadonlyMap<string, JarView>;
  onSelectRow: (row: JarLedgerRow) => void;
}) {
  const { palette } = useJarsUi();
  const ledger = useMemo(
    () => buildJarLedgerDays(d, allJarsById),
    [d, allJarsById],
  );

  return (
    <View
      style={{
        padding: 14,
        paddingBottom: 6,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          paddingBottom: 8,
        }}
      >
        <UiText size={15} weight={700}>
          Biến động tháng này
        </UiText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <UiText size={12} weight={700} color="inc">
            {`+${vnd(d.monthIn)}`}
          </UiText>
          <UiText size={12} weight={700} color="tx3">
            {`−${vnd(d.monthOut)}`}
          </UiText>
        </View>
      </View>

      {ledger.days.length === 0 ? (
        <UiText size={13} color="tx3" style={{ paddingVertical: 10 }}>
          Chưa có biến động trong tháng này.
        </UiText>
      ) : (
        ledger.days.map((day) => (
          <View key={day.day} style={{ paddingTop: 6 }}>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                gap: 6,
                paddingVertical: 4,
              }}
            >
              <UiText size={12} weight={700} color="tx3">
                {day.label}
              </UiText>
              <UiText size={12} weight={700} color="tx3">
                {`số dư cuối ngày ${day.endBalanceText}`}
              </UiText>
            </View>
            {day.rows.map((r) => (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`${r.title}, ${r.amountText} đồng`}
                onPress={() => onSelectRow(r)}
                style={({ pressed }) => ({
                  minHeight: dim.touch,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingVertical: 8,
                  borderTopWidth: 1,
                  borderTopColor: palette.bd,
                  backgroundColor: pressed ? palette.s2 : "transparent",
                })}
              >
                {r.kind === "expense" ? (
                  <CategoryIcon icon={r.icon} color={r.color} size="xs" />
                ) : (
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      backgroundColor: palette.s2,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <UiIcon
                      name={r.icon}
                      size={20}
                      color={r.kind === "in" ? "inc" : "tx2"}
                    />
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <UiText size={14} weight={700} numberOfLines={1}>
                    {r.title}
                  </UiText>
                  <UiText size={12} color="tx3" numberOfLines={1}>
                    {r.subtitle}
                  </UiText>
                </View>
                <UiText
                  size={15}
                  weight={700}
                  color={
                    r.kind === "expense"
                      ? "exp"
                      : r.kind === "in"
                        ? "inc"
                        : "tx2"
                  }
                >
                  {r.amountText}
                </UiText>
              </Pressable>
            ))}
          </View>
        ))
      )}

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: palette.bd,
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            backgroundColor: palette.s2,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="history" size={20} color="tx3" />
        </View>
        <UiText size={14} weight={700} color="tx2" style={{ flex: 1 }}>
          Dư từ tháng trước (giữ nguyên, không quét)
        </UiText>
        <UiText size={15} weight={700} color="tx2">
          {ledger.carryInText}
        </UiText>
      </View>
    </View>
  );
}

export function JarCategoriesCard({
  d,
  byId,
  onPickCategory,
}: {
  d: JarDetail;
  byId: ReadonlyMap<string, Category>;
  onPickCategory: (cat: Category) => void;
}) {
  const { palette } = useJarsUi();
  const spentByCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const tx of d.transactions) {
      m.set(tx.categoryId, (m.get(tx.categoryId) ?? 0) + tx.amount);
    }
    return m;
  }, [d.transactions]);

  if (d.kind !== "spend") return null;

  return (
    <View
      style={{
        padding: 14,
        borderRadius: 22,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <UiText size={15} weight={700}>
          {`Danh mục thuộc hũ · ${d.categoryIds.length}`}
        </UiText>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {d.categoryIds.map((cid) => {
          const cat = byId.get(cid);
          if (!cat) return null;
          const spent = spentByCat.get(cid) ?? 0;
          return (
            <Pressable
              key={cid}
              accessibilityRole="button"
              onPress={() => onPickCategory(cat)}
              style={{
                minHeight: 34,
                maxWidth: "100%",
                paddingVertical: 4,
                paddingLeft: 4,
                paddingRight: 10,
                borderRadius: 999,
                backgroundColor: palette.s2,
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 6,
              }}
            >
              <CategoryIcon
                icon={cat.icon}
                color={cat.color}
                size="xs"
                style={{ width: 26, height: 26, borderRadius: 13 }}
              />
              <UiText size={13} weight={700} color={spent > 0 ? "tx" : "tx2"}>
                {cat.name}
              </UiText>
              {spent > 0 ? (
                <UiText size={12} weight={700} color="tx3">
                  {shortVnd(spent)}
                </UiText>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <UiText size={10} color="tx3">
        Bấm vào một danh mục để chuyển sang hũ khác. Một giao dịch lẻ có thể gắn
        sang hũ khác ngay trong form.
      </UiText>
    </View>
  );
}
