import type { LoanDetail, LoanView } from "@jars/core";
import { breakpoints, spacing } from "@jars/ui";
import {
  EmptyState,
  PageTransition,
  Pressable,
  ScrollColumn,
  SkeletonBox,
  UiIcon,
  UiText,
  useJarsUi,
} from "@jars/ui/components";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { userMessage } from "../../data/errors";
import { useLoan, useLoans } from "../../data/queries";
import { screenState } from "../../ui/screen-state";
import { IconButton } from "../jars/jar-parts";
import { heroJarAmountSize, tint } from "../jars/jar-shared";
import { useLoanFlows } from "./loan-flows";
import {
  directionLabel,
  dueLabel,
  entryRow,
  isoDmy,
  outstandingCaption,
  paidPercent,
  vnd,
} from "./loans-logic";
import { EntryRow, LoanDetailSkeleton, PaidBar } from "./loans-parts";

function subtitle(d: Pick<LoanView, "direction" | "firstAt">): string {
  const dir = directionLabel(d.direction);
  return d.firstAt ? `${dir} · từ ${isoDmy(d.firstAt)}` : dir;
}

/** Thẻ "Còn nợ" + dòng hạn trả (V2MuonNoChiTiet). */
function SummaryCard({
  d,
  onEditDue,
}: {
  d: LoanDetail;
  onEditDue: () => void;
}) {
  const { palette } = useJarsUi();
  const done = d.status === "settled";
  const pct = paidPercent(d);
  const due = dueLabel(d);
  const dueText = done
    ? `Đã tất toán${d.lastAt ? ` ${isoDmy(d.lastAt)}` : ""}`
    : d.dueDate
      ? due.text.replace(/^Hẹn /, "Hẹn trả ")
      : "Chưa hẹn ngày trả";
  const border =
    d.status === "overdue"
      ? tint(palette.err, 0.45)
      : d.status === "due_soon"
        ? tint(palette.warn, 0.45)
        : palette.bd;
  const dueColor = done ? "ok" : due.color;
  return (
    <View
      accessibilityLabel={`${done ? "Đã xong" : outstandingCaption(d.direction)} ${vnd(d.outstanding)} đồng`}
      style={{
        padding: 16,
        borderRadius: 22,
        gap: 10,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: border,
      }}
    >
      <UiText
        size={12}
        weight={700}
        color="tx3"
        style={{ textTransform: "uppercase", letterSpacing: 0.5 }}
      >
        {done
          ? "Đã xong"
          : d.direction === "lend"
            ? `${d.person} còn nợ bạn`
            : `Bạn còn nợ ${d.person}`}
      </UiText>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "baseline",
          gap: 4,
        }}
      >
        <UiText
          size={heroJarAmountSize(vnd(d.outstanding), 34)}
          lineHeight={Math.round(
            heroJarAmountSize(vnd(d.outstanding), 34) * 1.2,
          )}
          weight={700}
        >
          {vnd(d.outstanding)}
        </UiText>
        <UiText size={18} weight={700} color="tx3">
          ₫
        </UiText>
      </View>
      <PaidBar pct={pct} height={10} />
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <UiText size={13} weight={700} color="tx2">
          {`Đã trả ${vnd(d.repaid)} / ${vnd(d.principal)}`}
        </UiText>
        <UiText size={13} weight={700} color="tx2">
          {done && d.forgiven > 0 && d.repaid === 0 ? "đã xoá nợ" : `${pct}%`}
        </UiText>
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingVertical: 6,
          paddingLeft: 12,
          paddingRight: 4,
          borderRadius: 14,
          backgroundColor: palette.s2,
        }}
      >
        <UiIcon
          name={done ? "task_alt" : due.icon}
          size={20}
          color={dueColor}
        />
        <UiText size={14} weight={700} color={dueColor} style={{ flex: 1 }}>
          {dueText}
        </UiText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đổi hạn trả"
          onPress={onEditDue}
          style={{
            minHeight: 36,
            paddingHorizontal: 10,
            justifyContent: "center",
          }}
        >
          <UiText size={13} weight={700} color="acc">
            Đổi hạn
          </UiText>
        </Pressable>
      </View>
    </View>
  );
}

function ActionButton({
  icon,
  label,
  primary,
  onPress,
  disabled,
}: {
  icon: string;
  label: string;
  primary?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled === true }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flex: 1,
        height: 52,
        borderRadius: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: primary ? palette.acc : palette.s1,
        borderWidth: primary ? 0 : 1,
        borderColor: palette.bd,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <UiIcon name={icon} size={22} color={primary ? "accTx" : "tx"} />
      <UiText size={15} weight={700} color={primary ? "accTx" : "tx"}>
        {label}
      </UiText>
    </Pressable>
  );
}

/** Thân chi tiết dùng chung cho màn mobile và panel desktop. */
function LoanBody({
  d,
  flows,
}: {
  d: LoanDetail;
  flows: ReturnType<typeof useLoanFlows>;
}) {
  const { palette } = useJarsUi();
  const lend = d.direction === "lend";
  const done = d.status === "settled";
  return (
    <>
      <SummaryCard d={d} onEditDue={() => flows.open("edit")} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <ActionButton
          primary
          icon="payments"
          label={lend ? "Ghi nhận trả" : "Ghi nhận đã trả"}
          disabled={done}
          onPress={() => flows.open("repay")}
        />
        <ActionButton
          icon="add"
          label={lend ? "Cho mượn thêm" : "Vay thêm"}
          onPress={() => flows.open("more")}
        />
      </View>
      {done ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={() => flows.open("settle")}
          style={{
            alignSelf: "center",
            minHeight: 40,
            paddingHorizontal: 12,
            justifyContent: "center",
          }}
        >
          <UiText size={14} weight={700} color="tx2">
            Tất toán…
          </UiText>
        </Pressable>
      )}
      <UiText
        size={13}
        weight={700}
        color="tx3"
        accessibilityRole="header"
        style={{
          marginTop: 4,
          paddingHorizontal: 2,
          textTransform: "uppercase",
          letterSpacing: 0.6,
        }}
      >
        {`Các lần ghi · ${d.entries.length}`}
      </UiText>
      <View
        style={{
          borderRadius: 18,
          borderWidth: 1,
          borderColor: palette.bd,
          backgroundColor: palette.s1,
          overflow: "hidden",
        }}
      >
        {d.entries.map((e, i) => (
          <EntryRow key={e.id} row={entryRow(e, d)} first={i === 0} />
        ))}
      </View>
      <UiText size={12} color="tx3" style={{ paddingHorizontal: 4 }}>
        Các lần ghi đổi Số dư nhưng không tính vào Thu/Chi, Thống kê hay Ngân
        sách.
      </UiText>
    </>
  );
}

function ErrorBox({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <View style={{ paddingVertical: 24 }}>
      <EmptyState
        tone="error"
        icon="cloud_off"
        title="Không tải được khoản này"
        description={userMessage(error)}
        actionLabel="Thử lại"
        actionIcon="refresh"
        onAction={onRetry}
      />
    </View>
  );
}

/** Panel chi tiết cạnh danh sách (desktop). */
export function LoanDetailPanel({
  id,
  onGone,
}: {
  id: string;
  onGone: () => void;
}) {
  const { palette } = useJarsUi();
  const q = useLoan(id);
  const loans = useLoans();
  const d = q.data;
  const preview = d ?? loans.data?.find((l) => l.id === id);
  const flows = useLoanFlows(d, onGone);
  const state = screenState({
    isPending: q.isPending,
    isError: q.isError,
    isFetching: q.isFetching,
    data: d,
  });

  return (
    <>
      <View
        accessibilityLabel={
          preview ? `Chi tiết ${preview.person}` : "Chi tiết khoản"
        }
        style={{
          padding: 18,
          borderRadius: 20,
          gap: 14,
          backgroundColor: palette.s1,
          borderWidth: 1,
          borderColor: palette.bd,
        }}
      >
        {state === "error" ? (
          <ErrorBox
            error={q.error}
            onRetry={() => {
              void q.refetch();
            }}
          />
        ) : d ? (
          <>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <UiText
                  size={19}
                  weight={700}
                  numberOfLines={1}
                  accessibilityRole="header"
                >
                  {d.person}
                </UiText>
                <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
                  {subtitle(d)}
                </UiText>
              </View>
              <IconButton
                icon="edit"
                label="Sửa khoản"
                onPress={() => flows.open("edit")}
              />
              <IconButton
                icon="delete"
                label="Xoá khoản"
                color="err"
                onPress={() => flows.open("delete")}
              />
            </View>
            <PageTransition variant="content" transitionKey={d.id}>
              <View style={{ gap: 14 }}>
                <LoanBody d={d} flows={flows} />
              </View>
            </PageTransition>
          </>
        ) : (
          <>
            {preview ? (
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <UiText
                    size={19}
                    weight={700}
                    numberOfLines={1}
                    accessibilityRole="header"
                  >
                    {preview.person}
                  </UiText>
                  <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
                    {subtitle(preview)}
                  </UiText>
                </View>
              </View>
            ) : (
              <View
                style={{
                  minHeight: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, gap: 6 }}>
                  <SkeletonBox
                    width="54%"
                    height={19}
                    borderRadius={7}
                    tone="s3"
                  />
                  <SkeletonBox
                    width="36%"
                    height={12}
                    borderRadius={5}
                    tone="s2"
                  />
                </View>
              </View>
            )}
            <LoanDetailSkeleton />
          </>
        )}
      </View>
      {flows.nodes}
    </>
  );
}

/** Màn chi tiết một khoản (mobile). Màn rộng chuyển về danh sách + panel. */
export function LoanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette } = useJarsUi();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const q = useLoan(id);
  const loans = useLoans();
  const d = q.data;
  const preview = d ?? loans.data?.find((l) => l.id === id);

  const close = () =>
    router.canGoBack() ? router.back() : router.replace("/hu");
  const flows = useLoanFlows(d, close);

  if (wide) {
    return (
      <Redirect
        href={{
          pathname: "/hu",
          params: { tab: "muon-no", loan: id },
        }}
      />
    );
  }

  const state = screenState({
    isPending: q.isPending,
    isError: q.isError,
    isFetching: q.isFetching,
    data: d,
  });
  const padX = Math.max(insets.left, spacing[4]);

  return (
    <PageTransition
      variant="route-push"
      style={{ flex: 1, minHeight: 0, backgroundColor: palette.bg }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={{
          paddingTop: insets.top + spacing[3],
          paddingHorizontal: padX,
          paddingBottom: 8,
          minHeight: insets.top + spacing[3] + 52,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <IconButton
          icon="arrow_back"
          label="Quay lại Mượn · nợ"
          onPress={close}
        />
        {preview ? (
          <>
            <View style={{ flex: 1, minWidth: 0 }}>
              <UiText
                size={20}
                weight={700}
                numberOfLines={1}
                accessibilityRole="header"
              >
                {preview.person}
              </UiText>
              <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
                {subtitle(preview)}
              </UiText>
            </View>
            {d ? (
              <>
                <IconButton
                  icon="edit"
                  label="Sửa khoản"
                  onPress={() => flows.open("edit")}
                />
                <IconButton
                  icon="delete"
                  label="Xoá khoản"
                  color="err"
                  onPress={() => flows.open("delete")}
                />
              </>
            ) : null}
          </>
        ) : (
          <View style={{ flex: 1, gap: 6 }}>
            <SkeletonBox width="52%" height={20} borderRadius={7} tone="s3" />
            <SkeletonBox width="36%" height={12} borderRadius={5} tone="s2" />
          </View>
        )}
      </View>
      <ScrollColumn
        contentContainerStyle={{
          paddingHorizontal: padX,
          paddingTop: 8,
          gap: 12,
        }}
      >
        {state === "error" ? (
          <ErrorBox
            error={q.error}
            onRetry={() => {
              void q.refetch();
            }}
          />
        ) : d ? (
          <PageTransition variant="content" transitionKey={d.id}>
            <View style={{ gap: 12 }}>
              <LoanBody d={d} flows={flows} />
            </View>
          </PageTransition>
        ) : (
          <LoanDetailSkeleton />
        )}
      </ScrollColumn>
      {flows.nodes}
    </PageTransition>
  );
}
