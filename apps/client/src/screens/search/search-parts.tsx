import { radius } from "@jars/ui";
import {
  CategoryIcon,
  DayHeader,
  dim,
  EmptyState,
  fontSize,
  Pressable,
  shape,
  TransactionCard,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { memo, type ReactNode } from "react";
import {
  type LayoutChangeEvent,
  Platform,
  TextInput,
  View,
} from "react-native";
import type { SearchDayGroup, SearchDayItem } from "./search-logic";
import { splitHighlight } from "./search-logic";

/* ---------------- Chữ có tô đậm phần khớp ---------------- */

/** Chữ với phần khớp tìm kiếm tô acc + đậm (800). `query` rỗng thì chữ thường. */
export function HighlightText({
  text,
  query,
  size,
  weight = 400,
  color = "tx",
  numberOfLines = 1,
}: {
  text: string;
  query: string;
  size: number;
  weight?: 400 | 600 | 700;
  color?: "tx" | "tx2" | "tx3";
  numberOfLines?: number;
}) {
  const nodes: ReactNode[] = [];
  let offset = 0;
  for (const seg of splitHighlight(text, query)) {
    nodes.push(
      seg.highlight ? (
        <UiText key={offset} size={size} weight={700} color="acc">
          {seg.text}
        </UiText>
      ) : (
        seg.text
      ),
    );
    offset += seg.text.length;
  }
  return (
    <UiText
      size={size}
      weight={weight}
      color={color}
      numberOfLines={numberOfLines}
      ellipsizeMode="tail"
    >
      {nodes.length > 0 ? nodes : text}
    </UiText>
  );
}

/* ---------------- Hàng kết quả ---------------- */

const ResultRow = memo(function ResultRow({
  item,
  query,
  first,
  selected,
  onOpen,
}: {
  item: SearchDayItem;
  query: string;
  first: boolean;
  selected: boolean;
  onOpen: (id: string, occurredAt: string) => void;
}) {
  const { palette } = useJarsUi();
  const { row, time, amountText } = item;
  const note = row.note?.trim() ?? "";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.category.name}, ${note ? `${note}, ` : ""}${time}, ${amountText}`}
      accessibilityState={{ selected }}
      onPress={() => onOpen(row.id, row.occurredAt)}
      style={({ pressed, hovered }) => ({
        minHeight: dim.touch,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 12,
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
        glyphSize={22}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <HighlightText
          text={row.category.name}
          query={query}
          size={fontSize.row}
          weight={700}
        />
        <View style={{ flexDirection: "row", minWidth: 0 }}>
          {note !== "" ? (
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <HighlightText
                text={note}
                query={query}
                size={fontSize.rowSub}
                color="tx3"
              />
            </View>
          ) : null}
          <UiText size={fontSize.rowSub} color="tx3" numberOfLines={1}>
            {note !== "" ? `\u00A0·\u00A0${time}` : time}
          </UiText>
        </View>
      </View>
      <UiText
        size={fontSize.row}
        weight={700}
        color={row.category.type === "income" ? "inc" : "exp"}
        align="right"
        numberOfLines={1}
      >
        {amountText}
      </UiText>
    </Pressable>
  );
});

/** Một khối ngày: tiêu đề (nhãn có năm + tổng ngày) và thẻ các hàng. */
export const SearchDayBlock = memo(function SearchDayBlock({
  group,
  query,
  selectedId,
  onOpen,
}: {
  group: SearchDayGroup;
  query: string;
  selectedId?: string | undefined;
  onOpen: (id: string, occurredAt: string) => void;
}) {
  return (
    <View style={{ paddingBottom: 14 }}>
      <DayHeader label={group.label} total={group.totalText} />
      <TransactionCard>
        {group.items.map((it, i) => (
          <ResultRow
            key={it.row.id}
            item={it}
            query={query}
            first={i === 0}
            selected={it.row.id === selectedId}
            onOpen={onOpen}
          />
        ))}
      </TransactionCard>
    </View>
  );
});

/* ---------------- Dòng tổng ---------------- */

export function SummaryLine({
  text,
  compact = false,
}: {
  text: string;
  compact?: boolean;
}) {
  return (
    <View
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      style={{ paddingHorizontal: 4, paddingBottom: compact ? 0 : 10 }}
    >
      <UiText size={fontSize.small} weight={700} color="tx2">
        {text}
      </UiText>
    </View>
  );
}

/* ---------------- Trạng thái ---------------- */

export function NoResults({
  filtered,
  onClear,
}: {
  filtered: boolean;
  onClear: () => void;
}) {
  return (
    <View style={{ paddingTop: 40 }}>
      <EmptyState
        icon="search_off"
        title="Không có giao dịch nào khớp"
        description="Thử bỏ dấu, gõ ít chữ hơn, hoặc gõ số tiền như 50k, 1tr5."
        {...(filtered
          ? {
              actionLabel: "Xoá lọc",
              actionIcon: "filter_alt_off",
              onAction: onClear,
            }
          : {})}
      />
    </View>
  );
}

/* ---------------- Ô tìm kiếm ---------------- */

export function SearchField({
  value,
  onChangeText,
  onClear,
  showEscHint = false,
}: {
  value: string;
  onChangeText: (t: string) => void;
  onClear: () => void;
  /** Desktop: nhãn "Esc" bên phải ô. */
  showEscHint?: boolean;
}) {
  const { palette, familyFor } = useJarsUi();
  const family = familyFor(600);
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        height: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingLeft: 12,
        paddingRight: 6,
        borderRadius: radius.lg,
        borderWidth: 1.5,
        borderColor: palette.acc,
        backgroundColor: palette.s1,
      }}
    >
      <UiIcon name="search" color="tx3" />
      <TextInput
        autoFocus
        value={value}
        onChangeText={onChangeText}
        placeholder="Ghi chú, danh mục, số tiền (50k)…"
        placeholderTextColor={palette.tx3}
        accessibilityLabel="Tìm giao dịch"
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        style={[
          {
            flex: 1,
            minWidth: 0,
            padding: 0,
            color: palette.tx,
            fontSize: 16,
            lineHeight: 22,
            ...(family ? { fontFamily: family } : null),
          },
          Platform.OS === "web"
            ? ({ outlineStyle: "none" } as Record<string, string>)
            : null,
        ]}
      />
      {value !== "" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Xoá chữ"
          onPress={onClear}
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <UiIcon name="cancel" size={20} color="tx3" />
        </Pressable>
      ) : null}
      {showEscHint && value === "" ? (
        <View
          style={{
            paddingHorizontal: 8,
            paddingVertical: 3,
            marginRight: 2,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: palette.bd,
          }}
        >
          <UiText size={12} weight={700} color="tx3">
            Esc
          </UiText>
        </View>
      ) : null}
    </View>
  );
}

export function BackButton({
  onPress,
  bordered = false,
}: {
  onPress: () => void;
  bordered?: boolean;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Quay lại"
      onPress={onPress}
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
      <UiIcon name="chevron_left" color="tx" />
    </Pressable>
  );
}

/* ---------------- Chip lọc ---------------- */

export function FilterChip({
  label,
  active,
  expanded,
  onPress,
  onLayout,
}: {
  label: string;
  active: boolean;
  expanded: boolean;
  onPress: () => void;
  onLayout?: ((e: LayoutChangeEvent) => void) | undefined;
}) {
  const { palette } = useJarsUi();
  return (
    <View onLayout={onLayout} style={{ flexShrink: 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Mở bộ lọc"
        accessibilityState={{ expanded, selected: active }}
        onPress={onPress}
        hitSlop={4}
        style={({ pressed }) => ({
          height: 36,
          paddingLeft: 14,
          paddingRight: 10,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: active ? palette.acc : palette.bd,
          backgroundColor: active || pressed ? palette.s2 : palette.s1,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
        })}
      >
        <UiText
          size={14}
          weight={700}
          color={active ? "acc" : "tx2"}
          numberOfLines={1}
        >
          {label}
        </UiText>
        <UiIcon name="expand_more" size={18} color={active ? "acc" : "tx2"} />
      </Pressable>
    </View>
  );
}

export function ClearFiltersChip({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Xoá lọc"
      onPress={onPress}
      hitSlop={4}
      style={{
        height: 36,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
      }}
    >
      <UiIcon name="filter_alt_off" size={18} color="tx2" />
      <UiText size={14} weight={700} color="tx2">
        Xoá lọc
      </UiText>
    </Pressable>
  );
}
