import { formatVnDate, type UnallocatedIncome } from "@jars/core";
import {
  dim,
  Pressable,
  resolveUiColor,
  SkeletonBox,
  type UiColor,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import type { ReactNode } from "react";
import { View } from "react-native";
import { cardJarAmountSize, mixHex, tint, vnd } from "./jar-shared";

export { GoalSubCard, GrowthHeroCard, SpendJarCard } from "./jar-cards";

export function useToneColor() {
  const { palette } = useJarsUi();
  return (c: UiColor): string => resolveUiColor(palette, c);
}

export function IconButton({
  icon,
  label,
  onPress,
  bordered = false,
  color = "tx",
  disabled = false,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  bordered?: boolean;
  color?: UiColor;
  disabled?: boolean;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: dim.touch,
        height: dim.touch,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? palette.s3 : palette.s1,
        borderWidth: bordered ? 1 : 0,
        borderColor: palette.bd,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <UiIcon name={icon} color={color} />
    </Pressable>
  );
}

export function BellButton({
  count,
  label,
  onPress,
}: {
  count: number;
  label: string;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View>
      <IconButton icon="notifications" label={label} onPress={onPress} />
      {count > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 6,
            right: 6,
            minWidth: 18,
            height: 18,
            paddingHorizontal: 4,
            borderRadius: 999,
            backgroundColor: palette.warn,
            borderWidth: 2,
            borderColor: palette.bg,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiText size={11} weight={700} color={palette.bg} lineHeight={13}>
            {count > 99 ? "99+" : String(count)}
          </UiText>
        </View>
      ) : null}
    </View>
  );
}

export function SectionTitle({
  label,
  right,
}: {
  label: string;
  right?: ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        paddingTop: 6,
        paddingHorizontal: 2,
        gap: 8,
      }}
    >
      <UiText size={13} weight={700} color="tx3" uppercase letterSpacing={0.65}>
        {label}
      </UiText>
      {right}
    </View>
  );
}

export type JarsMode = "jars" | "loans";

export function JarModeSwitch({
  value,
  onChange,
  loanCount,
}: {
  value: JarsMode;
  onChange: (m: JarsMode) => void;
  loanCount: number;
}) {
  const { palette } = useJarsUi();
  const options: { value: JarsMode; label: string }[] = [
    { value: "jars", label: "Hũ" },
    { value: "loans", label: "Mượn · nợ" },
  ];
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Hũ hoặc mượn nợ"
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 14,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
      }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{
              flex: 1,
              height: 40,
              borderRadius: 10,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              backgroundColor: on ? palette.s3 : "transparent",
            }}
          >
            <UiText size={15} weight={700} color={on ? "tx" : "tx3"}>
              {o.label}
            </UiText>
            {o.value === "loans" && loanCount > 0 ? (
              <View
                style={{
                  paddingHorizontal: 7,
                  paddingVertical: 1,
                  borderRadius: 999,
                  backgroundColor: palette.s2,
                }}
              >
                <UiText size={11} weight={700} color="tx2">
                  {String(loanCount)}
                </UiText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function UnallocatedCard({
  unallocated,
  pending,
  onSplitPending,
}: {
  unallocated: number | null;
  pending: readonly UnallocatedIncome[];
  onSplitPending: (item: UnallocatedIncome) => void;
}) {
  const { palette } = useJarsUi();
  const firstPending = pending[0] ?? null;

  const unallocText = unallocated === null ? "—" : vnd(unallocated);

  return (
    <View
      accessibilityLabel="Chưa chia"
      style={{
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 20,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            backgroundColor: palette.s3,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="inbox" size={22} color="tx2" />
        </View>
        <View style={{ flex: 1, minWidth: 140, gap: 2 }}>
          <UiText size={15} weight={700}>
            Chưa chia
          </UiText>
          <UiText size={12} weight={600} color="tx3">
            Tiền thật chưa thuộc hũ nào
          </UiText>
        </View>
        <UiText
          size={cardJarAmountSize(unallocText, 18)}
          weight={700}
          color={unallocated !== null && unallocated < 0 ? "warn" : "tx"}
        >
          {unallocText}
        </UiText>
      </View>

      {firstPending ? (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 10,
            paddingVertical: 8,
            paddingLeft: 12,
            paddingRight: 8,
            borderRadius: 14,
            backgroundColor: mixHex(palette.acc, palette.s2, 0.09),
          }}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: palette.acc,
            }}
          />
          <View style={{ flex: 1, minWidth: 140 }}>
            <UiText size={13} weight={700}>
              {`${pending.length} khoản thu chưa chia`}
            </UiText>
            <UiText size={12} weight={600} color="tx2">
              {`${firstPending.transaction.category.name} +${vnd(firstPending.transaction.amount)} · ${formatVnDate(firstPending.transaction.occurredAt, "short").slice(0, 5)}`}
            </UiText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chia khoản thu"
            onPress={() => onSplitPending(firstPending)}
            style={({ pressed }) => ({
              height: 40,
              paddingHorizontal: 16,
              borderRadius: 12,
              backgroundColor: pressed ? tint(palette.acc, 0.85) : palette.acc,
              alignItems: "center",
              justifyContent: "center",
            })}
          >
            <UiText size={14} weight={700} color="accTx">
              Chia
            </UiText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export function UncategorizedSpendCard({
  amount,
  count,
  detail,
  onPress,
}: {
  amount: number;
  count: number;
  detail: string;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${count} chi chưa xếp hũ, ${vnd(amount)} đồng`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 18,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: palette.bd,
        backgroundColor: pressed ? palette.s2 : "transparent",
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 13,
          backgroundColor: palette.s2,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiIcon name="help" size={22} color="tx2" />
      </View>
      <View style={{ flex: 1, minWidth: 140, gap: 2 }}>
        <UiText size={15} weight={700}>
          {`${count} chi chưa xếp hũ`}
        </UiText>
        <UiText size={12} weight={600} color="tx3">
          {`${detail} · đang trừ vào Chưa chia`}
        </UiText>
      </View>
      <View
        style={{
          height: 36,
          paddingHorizontal: 12,
          borderRadius: 12,
          backgroundColor: palette.s2,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <UiText size={13} weight={700} color="acc">
          Gán hũ
        </UiText>
      </View>
    </Pressable>
  );
}

export function JarsSkeleton({ desktop }: { desktop: boolean }) {
  return (
    <View
      accessibilityLabel="Đang tải"
      accessibilityRole="progressbar"
      style={{ gap: 12 }}
    >
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={22}
        style={{ padding: 16, gap: 10 }}
      >
        <SkeletonBox width={140} height={20} borderRadius={6} tone="s3" />
        <SkeletonBox width={200} height={36} borderRadius={8} tone="s3" />
      </SkeletonBox>
      <View
        style={{
          flexDirection: desktop ? "row" : "column",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        {[0, 1, 2, 3].map((i) => (
          <SkeletonBox
            key={i}
            tone="s1"
            bordered
            borderRadius={20}
            style={{
              padding: 14,
              gap: 10,
              ...(desktop ? { width: "48.5%", minWidth: 240 } : null),
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <SkeletonBox width={40} height={40} borderRadius={13} tone="s3" />
              <View style={{ flex: 1, gap: 6 }}>
                <SkeletonBox
                  width="45%"
                  height={16}
                  borderRadius={6}
                  tone="s3"
                />
                <SkeletonBox
                  width="65%"
                  height={12}
                  borderRadius={5}
                  tone="s2"
                />
              </View>
            </View>
            <SkeletonBox width="100%" height={6} borderRadius={999} tone="s3" />
          </SkeletonBox>
        ))}
      </View>
    </View>
  );
}
