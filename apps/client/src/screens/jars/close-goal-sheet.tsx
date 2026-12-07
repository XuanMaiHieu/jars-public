import { radius, spacing, typeScale } from "@jars/ui";
import {
  Button,
  CategoryIcon,
  ResponsiveSheet,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { View } from "react-native";
import {
  buildCloseGoalSummary,
  type CloseGoalDest,
} from "./close-goal-sheet-logic";
import { mixHex, tint } from "./jar-shared";

export interface CloseGoalSheetProps {
  visible: boolean;
  name: string;
  balance: number;
  totalSpent: number;
  dest: CloseGoalDest;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Drawer trên mobile / Popup trên desktop xác nhận đóng mục tiêu kèm số dư hoàn về. */
export function CloseGoalSheet({
  visible,
  name,
  balance,
  totalSpent,
  dest,
  loading,
  onCancel,
  onConfirm,
}: CloseGoalSheetProps) {
  const { palette } = useJarsUi();
  const s = buildCloseGoalSummary({ name, balance, totalSpent, dest });

  const heroColor =
    s.kind === "refund"
      ? palette.inc
      : s.kind === "shortfall"
        ? palette.warn
        : palette.tx;
  const heroBorder =
    s.kind === "refund"
      ? tint(palette.inc, 0.35)
      : s.kind === "shortfall"
        ? tint(palette.warn, 0.38)
        : palette.bd;
  const heroBg =
    s.kind === "refund"
      ? mixHex(palette.inc, palette.s2, 0.08)
      : s.kind === "shortfall"
        ? mixHex(palette.warn, palette.s2, 0.08)
        : palette.s2;

  return (
    <ResponsiveSheet
      visible={visible}
      onClose={onCancel}
      title={s.title}
      size="sm"
      footer={
        <View
          style={{
            flexDirection: "row",
            gap: spacing[2],
            paddingHorizontal: spacing[4],
            paddingTop: spacing[3],
            paddingBottom: spacing[4],
            borderTopWidth: 1,
            borderTopColor: palette.bd,
            backgroundColor: palette.s1,
          }}
        >
          <Button
            label="Huỷ"
            variant="secondary"
            disabled={loading}
            onPress={onCancel}
            style={{ minWidth: 96 }}
          />
          <Button
            label={s.confirmLabel}
            variant="primary"
            loading={loading}
            onPress={onConfirm}
            style={{
              flex: 1,
              ...(s.kind === "shortfall"
                ? { backgroundColor: palette.warn }
                : {}),
            }}
          />
        </View>
      }
    >
      <View
        style={{
          paddingHorizontal: spacing[4],
          paddingBottom: spacing[4],
          gap: spacing[3],
        }}
      >
        <View
          style={{
            padding: spacing[4],
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: heroBorder,
            backgroundColor: heroBg,
            gap: spacing[2],
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing[2],
            }}
          >
            <UiText
              size={typeScale.label.size}
              weight={700}
              color="tx2"
              style={{ flex: 1 }}
            >
              {s.heroLabel}
            </UiText>
            <DestBadge dest={s.dest} />
          </View>
          <UiText
            size={28}
            lineHeight={34}
            weight={700}
            style={{ color: heroColor, fontVariant: ["tabular-nums"] }}
          >
            {s.heroAmountText}
          </UiText>
        </View>

        <View
          style={{
            paddingHorizontal: spacing[4],
            paddingVertical: spacing[3],
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: palette.bd,
            backgroundColor: palette.s2,
            gap: spacing[2],
          }}
        >
          <SummaryRow
            label="Tổng đã nạp vào mục tiêu"
            value={s.depositedText}
          />
          <SummaryRow
            label="Đã chi cho mục tiêu"
            value={s.spentText}
            valueColor={totalSpent > 0 ? palette.exp : palette.tx}
          />
          <View
            style={{
              paddingTop: spacing[2],
              borderTopWidth: 1,
              borderTopColor: palette.bd,
            }}
          >
            <SummaryRow
              label={s.summaryRowLabel}
              value={s.summaryRowAmountText}
              valueColor={heroColor}
              bold
            />
          </View>
        </View>
      </View>
    </ResponsiveSheet>
  );
}

function DestBadge({ dest }: { dest: CloseGoalDest }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingLeft: 5,
        paddingRight: 10,
        paddingVertical: 4,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: palette.bd,
        backgroundColor: palette.s2,
      }}
    >
      {dest.kind === "parent" ? (
        <CategoryIcon
          icon={dest.icon ?? "savings"}
          color={dest.color ?? palette.acc}
          size="xs"
          style={{ width: 20, height: 20, borderRadius: 6 }}
        />
      ) : (
        <UiIcon name="inbox" size={14} color="tx2" />
      )}
      <UiText size={typeScale.small.size} weight={700}>
        {dest.name}
      </UiText>
    </View>
  );
}

function SummaryRow({
  label,
  value,
  valueColor,
  bold,
}: {
  label: string;
  value: string;
  valueColor?: string;
  bold?: boolean;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing[2],
      }}
    >
      <UiText
        size={typeScale.body.size}
        weight={700}
        color={bold ? "tx" : "tx2"}
      >
        {label}
      </UiText>
      <UiText
        size={typeScale.body.size}
        weight={700}
        style={{
          color: valueColor ?? palette.tx,
          fontVariant: ["tabular-nums"],
        }}
      >
        {value}
      </UiText>
    </View>
  );
}
