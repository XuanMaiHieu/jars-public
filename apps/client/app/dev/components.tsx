import { addMonths, formatVnd, parseVndInput } from "@jars/core";
import { categoryStyle, colors, type ResolvedTheme, spacing } from "@jars/ui";
import {
  AmountDisplay,
  Button,
  CategoryGrid,
  CategoryIcon,
  DayHeader,
  Dialog,
  EmptyState,
  Input,
  JarsUiProvider,
  MonthSwitcher,
  NumericKeypad,
  ScrollColumn,
  SegmentedControl,
  Sidebar,
  SummaryCard,
  SyncStatusBadge,
  spentPercent,
  TabBar,
  TextArea,
  ToastProvider,
  TransactionCard,
  TransactionRow,
  UiText,
  useToast,
} from "@jars/ui/components";
import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { useFont } from "../../src/fonts/font-provider";
import { NAV_ENTRIES } from "../../src/navigation/nav-items";

type TxType = "expense" | "income";
type PeriodFilter = "day" | "week" | "month";

function cat(name: string) {
  const c = categoryStyle.categories.find((x) => x.name === name);
  return { icon: c?.icon ?? "more_horiz", color: c?.color ?? "#AEB6C4" };
}

const GRID_ITEMS = categoryStyle.categories
  .filter((c) => c.type === "expense")
  .slice(0, 8)
  .map((c) => ({ id: c.name, name: c.name, icon: c.icon, color: c.color }));

const SAMPLE_CATEGORIES = categoryStyle.categories.slice(0, 6);

function Section({
  title,
  width,
  children,
}: {
  title: string;
  width?: number;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: spacing[3], width: width ?? 390, maxWidth: "100%" }}>
      <UiText size={12} weight={700} color="tx3" letterSpacing={1} uppercase>
        {title}
      </UiText>
      {children}
    </View>
  );
}

function Showcase({
  mode,
  onChangeMode,
}: {
  mode: ResolvedTheme;
  onChangeMode: (next: ResolvedTheme) => void;
}) {
  const palette = colors[mode];
  const { showToast } = useToast();

  // Component cơ bản
  const [txType, setTxType] = useState<TxType>("expense");
  const [period, setPeriod] = useState<PeriodFilter>("month");
  const [note, setNote] = useState("Cà phê sữa");
  const [amountText, setAmountText] = useState("0");
  const [longNote, setLongNote] = useState(
    "Chị A mượn, hẹn trả 20/11 — tiếng Việt đủ dấu ạ ẹ ỗ ữ ự ₫",
  );
  const [defaultDialogOpen, setDefaultDialogOpen] = useState(false);
  const [dangerDialogOpen, setDangerDialogOpen] = useState(false);
  const [lastAction, setLastAction] = useState("Chưa có thao tác");

  // Component phức tạp
  const [digits, setDigits] = useState("28000");
  const [kind, setKind] = useState<TxType>("expense");
  const [month, setMonth] = useState("2026-11");
  const [selected, setSelected] = useState<string | null>("Đồ uống");
  const [tab, setTab] = useState("index");
  const [side, setSide] = useState("index");

  const parsed = parseVndInput(digits);
  const income = 120_000_000;
  const expense = 8_500_000;

  return (
    <ScrollColumn
      style={{ backgroundColor: palette.bg }}
      contentContainerStyle={{
        padding: spacing[6],
        gap: spacing[8],
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "flex-start",
      }}
    >
      <View style={{ width: "100%", gap: spacing[3] }}>
        <UiText size={22} weight={700}>
          @jars/ui · Component Showcase
        </UiText>
        <UiText size={14} color="tx2">
          {`Theme: ${mode} · parseVndInput("${digits}") → ${parsed === null ? "null" : formatVnd(parsed)} · thêm ?theme=light để mở bản sáng`}
        </UiText>
        <View style={{ maxWidth: 360 }}>
          <SegmentedControl
            accessibilityLabel="Chọn theme xem thử"
            value={mode}
            onChange={onChangeMode}
            options={[
              { value: "dark", label: "Giao diện Tối", tone: "accent" },
              { value: "light", label: "Giao diện Sáng", tone: "accent" },
            ]}
          />
        </View>
      </View>

      <Section title="Button">
        <Button
          label="Lưu giao dịch"
          variant="primary"
          iconName="check"
          onPress={() => setLastAction("Nhấn Primary")}
        />
        <Button
          label="Đồng bộ ngay"
          variant="secondary"
          iconName="sync"
          onPress={() => setLastAction("Nhấn Secondary")}
        />
        <Button
          label="Huỷ"
          variant="ghost"
          onPress={() => setLastAction("Nhấn Ghost")}
        />
        <Button
          label="Xoá"
          variant="danger"
          iconName="delete"
          onPress={() => setLastAction("Nhấn Danger")}
        />
        <Button
          label="Xoá vĩnh viễn"
          variant="danger-solid"
          iconName="delete"
          onPress={() => setLastAction("Nhấn Danger solid")}
        />
        <Button label="Không khả dụng" variant="primary" disabled />
        <Button label="Đang lưu…" variant="primary" loading />
      </Section>

      <Section title="Input & TextArea">
        <Input
          label="Ghi chú"
          placeholder="Nhập ghi chú…"
          value={note}
          onChangeText={setNote}
        />
        <Input
          label="Số tiền"
          placeholder="0"
          value={amountText}
          onChangeText={setAmountText}
          error="Số tiền phải lớn hơn 0"
          keyboardType="numeric"
        />
        <Input
          label="Danh mục (vô hiệu hoá)"
          value="Xăng"
          disabled
          helperText="Không đổi được khi đã khoá"
        />
        <TextArea
          label="Mô tả chi tiết"
          placeholder="Ghi chú nhiều dòng…"
          value={longNote}
          onChangeText={setLongNote}
        />
        <TextArea
          label="Ghi chú có lỗi"
          value=""
          placeholder="Bắt buộc nhập…"
          error="Nội dung không được để trống"
          rows={3}
        />
      </Section>

      <Section title="SegmentedControl">
        <SegmentedControl
          accessibilityLabel="Loại giao dịch"
          value={txType}
          onChange={setTxType}
          options={[
            { value: "expense", label: "Chi", tone: "expense" },
            { value: "income", label: "Thu", tone: "income" },
          ]}
        />
        <SegmentedControl
          accessibilityLabel="Khoảng thời gian"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "day", label: "Ngày", tone: "accent" },
            { value: "week", label: "Tuần", tone: "accent" },
            { value: "month", label: "Tháng", tone: "accent" },
          ]}
        />
        <SegmentedControl
          accessibilityLabel="Loại bị khoá"
          value="expense"
          onChange={() => undefined}
          disabled
          options={[
            { value: "expense", label: "Chi", tone: "expense" },
            { value: "income", label: "Thu", tone: "income" },
          ]}
        />
      </Section>

      <Section title="CategoryIcon (xs / sm / md / lg)">
        {(["xs", "sm", "md", "lg"] as const).map((size) => (
          <View
            key={size}
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: spacing[3],
            }}
          >
            {SAMPLE_CATEGORIES.map((c) => (
              <CategoryIcon
                key={`${size}-${c.name}`}
                icon={c.icon}
                color={c.color}
                size={size}
                accessibilityLabel={c.name}
              />
            ))}
          </View>
        ))}
        <View style={{ flexDirection: "row", gap: spacing[3] }}>
          <CategoryIcon
            icon="category"
            size="md"
            accessibilityLabel="Mặc định"
          />
        </View>
      </Section>

      <Section title="SyncStatusBadge">
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing[2] }}
        >
          <SyncStatusBadge status="synced" />
          <SyncStatusBadge status="syncing" />
          <SyncStatusBadge status="error" />
          <SyncStatusBadge status="offline" />
        </View>
        <SyncStatusBadge
          variant="card"
          status="synced"
          detail="08:57 · Google Sheet"
        />
      </Section>

      <Section title="Dialog & Toast">
        <Button
          label="Mở Dialog mặc định"
          variant="secondary"
          onPress={() => setDefaultDialogOpen(true)}
        />
        <Button
          label="Mở Dialog xác nhận xoá"
          variant="danger"
          iconName="delete"
          onPress={() => setDangerDialogOpen(true)}
        />
        <Button
          label="Hiện Toast có Hoàn tác"
          variant="primary"
          onPress={() =>
            showToast({
              message: "Đã lưu · chờ đồng bộ",
              actionLabel: "Hoàn tác",
              onAction: () => setLastAction("Đã nhấn Hoàn tác trên Toast"),
            })
          }
        />
        <Button
          label="Hiện Toast lỗi (6 giây)"
          variant="secondary"
          onPress={() =>
            showToast({
              message: "Không thể kết nối máy chủ",
              tone: "error",
              durationMs: 6000,
            })
          }
        />
        <UiText size={12} color="tx2">
          {`Trạng thái tương tác: ${lastAction}`}
        </UiText>
      </Section>

      <Section title="EmptyState">
        <EmptyState
          icon="savings"
          title="Tháng 12 chưa có giao dịch"
          description="Ghi khoản đầu tiên, số dư và danh sách sẽ hiện ở đây."
          actionLabel="Thêm giao dịch"
          actionIcon="add"
          onAction={() => setLastAction("Nhấn Thêm giao dịch từ EmptyState")}
        />
      </Section>

      <Section title="MonthSwitcher (mobile)">
        <MonthSwitcher
          month={month}
          onPrev={() => setMonth(addMonths(month, -1))}
          onNext={() => setMonth(addMonths(month, 1))}
        />
      </Section>

      <Section title="MonthSwitcher (desktop)">
        <MonthSwitcher
          variant="desktop"
          month={month}
          onPrev={() => setMonth(addMonths(month, -1))}
          onNext={() => setMonth(addMonths(month, 1))}
        />
      </Section>

      <Section title="SummaryCard">
        <SummaryCard
          balanceText={formatVnd(income - expense, { sign: "always" })}
          incomeText={formatVnd(income, { sign: "always", symbol: false })}
          expenseText={formatVnd(-expense, { symbol: false })}
          spentPercent={spentPercent(income, expense)}
          syncBadge={<SyncStatusBadge status="synced" />}
        />
      </Section>

      <Section title="Ngày + giao dịch">
        <View>
          <DayHeader label="Thứ Năm, 05/11" total="+7.000.000" />
          <TransactionCard>
            <TransactionRow
              first
              categoryName="Nhà ở"
              {...cat("Nhà ở")}
              time="18:17"
              amountText="−3.000.000"
              type="expense"
              onPress={() => undefined}
            />
            <TransactionRow
              categoryName="Lương"
              {...cat("Lương")}
              time="18:16"
              amountText="+15.000.000"
              type="income"
              onPress={() => undefined}
            />
            <TransactionRow
              categoryName="Đột xuất"
              {...cat("Đột xuất")}
              note="Chị A mượn, hẹn trả 20/11 — ghi chú rất dài để kiểm tra việc cắt bớt bằng dấu ba chấm"
              time="22:07"
              amountText="−5.000.000"
              type="expense"
              onPress={() => undefined}
            />
          </TransactionCard>
        </View>
      </Section>

      <Section title="AmountDisplay + CategoryGrid + NumericKeypad">
        <SegmentedControl
          accessibilityLabel="Loại giao dịch (số tiền)"
          value={kind}
          onChange={setKind}
          options={[
            { value: "expense", label: "Chi", tone: "expense" },
            { value: "income", label: "Thu", tone: "income" },
          ]}
        />
        <AmountDisplay digits={digits} type={kind} />
        <CategoryGrid
          items={GRID_ITEMS}
          selectedId={selected}
          onSelect={setSelected}
        />
        <NumericKeypad value={digits} onChange={setDigits} />
      </Section>

      <Section title="TabBar (mobile)">
        <View style={{ borderRadius: 16, overflow: "hidden" }}>
          <TabBar items={NAV_ENTRIES} activeKey={tab} onSelect={setTab} />
        </View>
      </Section>

      <Section title="Sidebar (desktop)" width={260}>
        <View style={{ height: 420, flexDirection: "column" }}>
          <Sidebar
            items={NAV_ENTRIES}
            activeKey={side}
            onSelect={setSide}
            sync={{
              status: "synced",
              label: "Đã đồng bộ",
              detail: "08:57 · Google Sheet",
            }}
          />
        </View>
      </Section>

      <Dialog
        visible={defaultDialogOpen}
        title="Đồng bộ dữ liệu ngay?"
        description="Dữ liệu mới trên máy và Google Sheet sẽ được đối chiếu và cập nhật."
        confirmLabel="Đồng bộ"
        onCancel={() => setDefaultDialogOpen(false)}
        onConfirm={() => {
          setDefaultDialogOpen(false);
          showToast("Đã bắt đầu đồng bộ");
        }}
      />

      <Dialog
        visible={dangerDialogOpen}
        variant="danger"
        title="Xoá giao dịch này?"
        description="−5.000.000 ₫ · Đột xuất · 10/11. Giao dịch sẽ biến mất ở web, Android và Google Sheet sau lần đồng bộ tới."
        onCancel={() => setDangerDialogOpen(false)}
        onConfirm={() => {
          setDangerDialogOpen(false);
          showToast({
            message: "Đã xoá giao dịch",
            actionLabel: "Hoàn tác",
            onAction: () => setLastAction("Khôi phục giao dịch"),
          });
        }}
      />
    </ScrollColumn>
  );
}

/**
 * Trang xem thử mọi component của `@jars/ui` (chỉ dev), có công tắc Tối/Sáng.
 * `?theme=light|dark` chọn theme ban đầu (tiện chụp ảnh).
 */
export default function DevComponentsScreen() {
  const { theme } = useLocalSearchParams<{ theme?: string }>();
  const font = useFont();
  const [mode, setMode] = useState<ResolvedTheme>(
    theme === "light" ? "light" : "dark",
  );

  if (!__DEV__) return <Redirect href="/" />;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <JarsUiProvider mode={mode} familyFor={font.familyFor}>
        <ToastProvider>
          <Showcase mode={mode} onChangeMode={setMode} />
        </ToastProvider>
      </JarsUiProvider>
    </>
  );
}
