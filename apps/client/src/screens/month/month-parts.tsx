import type { CheckpointListItem } from "@jars/core";
import {
  CategoryIcon,
  DayHeader,
  dim,
  fontSize,
  Pressable,
  SkeletonBox,
  shape,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { memo } from "react";
import { View } from "react-native";
import { CheckpointRow } from "../balance/balance-parts";
import { LoanEntryRow } from "./loan-entry-row";
import type { DayGroup, DayItem } from "./month-model";

/** Nút icon tìm kiếm 44×44 ở header màn Tháng (PRD-03 §2). */
export function SearchButton({
  onPress,
  bordered = false,
}: {
  onPress: () => void;
  bordered?: boolean | undefined;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Tìm giao dịch"
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: dim.touch,
        height: dim.touch,
        borderRadius: shape.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? palette.s3 : palette.s1,
        borderWidth: bordered ? 1 : 0,
        borderColor: palette.bd,
      })}
    >
      <UiIcon name="search" color="tx" />
    </Pressable>
  );
}

/** Hàng giao dịch một dòng của desktop: bubble · tên · ghi chú · giờ · số tiền. */
function DesktopRow({
  item,
  first,
  selected,
  compact,
  onPress,
}: {
  item: DayItem;
  first: boolean;
  selected: boolean;
  compact: boolean;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  const { row } = item;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.category.name}, ${item.amountText}`}
      onPress={onPress}
      style={({
        pressed,
        hovered,
      }: {
        pressed: boolean;
        hovered?: boolean;
      }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: 12,
        paddingHorizontal: 16,
        backgroundColor:
          selected || pressed || hovered ? palette.s2 : "transparent",
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.bd,
      })}
    >
      <CategoryIcon
        icon={row.category.icon}
        color={row.category.color}
        size="sm"
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={fontSize.row} weight={700} numberOfLines={1}>
          {row.category.name}
        </UiText>
      </View>
      {compact ? null : (
        <View style={{ flex: 2, minWidth: 0 }}>
          <UiText size={14} color="tx3" numberOfLines={1}>
            {row.note?.trim() ?? ""}
          </UiText>
        </View>
      )}
      <View style={{ width: 48 }}>
        <UiText size={fontSize.small} color="tx3">
          {item.time}
        </UiText>
      </View>
      <View style={{ minWidth: compact ? 96 : 120 }}>
        <UiText
          size={fontSize.row}
          weight={700}
          color={row.category.type === "income" ? "inc" : "exp"}
          align="right"
        >
          {item.amountText}
        </UiText>
      </View>
    </Pressable>
  );
}

/** Một khối ngày dạng desktop (tiêu đề + thẻ các hàng một dòng). */
export const DesktopDayBlock = memo(function DesktopDayBlock({
  group,
  selectedId,
  compact = false,
  onOpen,
  onOpenCheckpoint,
  onOpenLoan,
}: {
  group: DayGroup;
  selectedId?: string | undefined;
  compact?: boolean | undefined;
  onOpen: (id: string) => void;
  onOpenCheckpoint: (checkpoint: CheckpointListItem) => void;
  onOpenLoan: (loanId: string) => void;
}) {
  const { palette } = useJarsUi();
  return (
    <View style={{ paddingBottom: 14 }}>
      <DayHeader label={group.label} total={group.totalText} />
      <View
        style={{
          backgroundColor: palette.s1,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: palette.bd,
          overflow: "hidden",
        }}
      >
        {group.entries.map((e, i) =>
          e.kind === "tx" ? (
            <DesktopRow
              key={e.key}
              item={e.item}
              first={i === 0}
              selected={e.item.row.id === selectedId}
              compact={compact}
              onPress={() => onOpen(e.item.row.id)}
            />
          ) : e.kind === "loan" ? (
            <LoanEntryRow
              key={e.key}
              item={e.item}
              first={i === 0}
              desktop
              compact={compact}
              onPress={() => onOpenLoan(e.item.entry.loanId)}
            />
          ) : (
            <CheckpointRow
              key={e.key}
              item={e.item}
              first={i === 0}
              desktop
              onPress={() => onOpenCheckpoint(e.item.checkpoint)}
            />
          ),
        )}
      </View>
    </View>
  );
});

/** Khối khung xương cho trạng thái đang tải (TrangThai.dc.html). */
export function SkeletonRows({ count = 6 }: { count?: number }) {
  const widths = ["52%", "38%", "46%", "60%", "34%", "48%"] as const;
  return (
    <View
      accessibilityLabel="Đang tải"
      accessibilityRole="progressbar"
      style={{ gap: 10 }}
    >
      {Array.from({ length: count }, (_, i) => (
        <SkeletonBox
          // biome-ignore lint/suspicious/noArrayIndexKey: danh sách khung xương tĩnh
          key={i}
          tone="s1"
          bordered
          borderRadius={16}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            padding: 12,
          }}
        >
          <SkeletonBox width={40} height={40} borderRadius={13} tone="s3" />
          <View style={{ flex: 1, gap: 6 }}>
            <SkeletonBox
              width={widths[i % widths.length] ?? "40%"}
              height={12}
              borderRadius={6}
              tone="s3"
            />
            <SkeletonBox width={60} height={10} borderRadius={5} tone="s2" />
          </View>
          <SkeletonBox width={72} height={14} borderRadius={7} tone="s3" />
        </SkeletonBox>
      ))}
    </View>
  );
}
