import type { LoanView } from "@jars/core";
import { radius, SCRIM } from "@jars/ui";
import {
  Pressable,
  ScrollColumn,
  SkeletonBox,
  type UiColor,
  UiIcon,
  UiText,
  useJarsUi,
  useSheetEscapeDismiss,
} from "@jars/ui/components";
import type { ReactNode, RefObject } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { cardJarAmountSize, tint } from "../jars/jar-shared";
import type { ViewRef } from "../transaction-form/date-time-fields";
import {
  dueLabel,
  type EntryRowModel,
  loanAria,
  loanSubline,
  outstandingCaption,
  paidPercent,
  vnd,
} from "./loans-logic";

/** Thanh tiến độ đã trả (màu `inc`). */
export function PaidBar({ pct, height = 8 }: { pct: number; height?: number }) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        height,
        borderRadius: 999,
        backgroundColor: palette.s3,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height,
          width: `${pct}%`,
          borderRadius: 999,
          backgroundColor: palette.inc,
        }}
      />
    </View>
  );
}

/** Hai thẻ tổng "Người khác nợ bạn" / "Bạn đang nợ". */
export function TotalCard({
  icon,
  iconColor,
  label,
  amount,
  sub,
}: {
  icon: string;
  iconColor: UiColor;
  label: string;
  amount: number;
  sub: string;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${vnd(amount)}, ${sub}`}
      style={{
        flex: 1,
        minWidth: 0,
        padding: 14,
        borderRadius: 18,
        backgroundColor: palette.s1,
        borderWidth: 1,
        borderColor: palette.bd,
        gap: 2,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <UiIcon name={icon} size={18} color={iconColor} />
        <UiText
          size={11}
          weight={700}
          color="tx3"
          numberOfLines={1}
          style={{ flex: 1, textTransform: "uppercase", letterSpacing: 0.5 }}
        >
          {label}
        </UiText>
      </View>
      <UiText size={cardJarAmountSize(vnd(amount), 20)} weight={700}>
        {vnd(amount)}
      </UiText>
      <UiText size={12} color="tx3" numberOfLines={1}>
        {sub}
      </UiText>
    </View>
  );
}

/** Banner "Có N giao dịch Chi giống cho mượn". */
export function ConvertBanner({
  count,
  detail,
  onPress,
}: {
  count: number;
  detail: string;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Có ${count} giao dịch Chi giống cho mượn. ${detail}`}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: tint(palette.acc, 0.5),
        backgroundColor: tint(palette.acc, 0.08),
      }}
    >
      <UiIcon name="auto_fix_high" size={22} color="acc" />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <UiText size={14} weight={700}>
          {`Có ${count} giao dịch Chi giống cho mượn`}
        </UiText>
        <UiText size={12} color="tx2">
          {detail}
        </UiText>
      </View>
      <UiIcon name="chevron_right" size={22} color="tx3" />
    </Pressable>
  );
}

/** Thẻ một khoản ở danh sách. */
export function LoanCard({
  loan,
  selected = false,
  onPress,
}: {
  loan: LoanView;
  selected?: boolean;
  onPress: () => void;
}) {
  const { palette } = useJarsUi();
  const due = dueLabel(loan);
  const done = loan.status === "settled";
  const warnBorder =
    loan.status === "overdue"
      ? tint(palette.err, 0.45)
      : loan.status === "due_soon"
        ? tint(palette.warn, 0.45)
        : palette.bd;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={loanAria(loan)}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        padding: 14,
        borderRadius: 20,
        gap: 10,
        backgroundColor: selected ? palette.s2 : palette.s1,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? palette.acc : warnBorder,
        opacity: done ? 0.8 : 1,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: palette.acc,
          }}
        >
          <UiIcon name="handshake" size={22} color="accTx" />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <UiText size={16} weight={700} numberOfLines={1}>
            {loan.person}
          </UiText>
          <UiText size={12} weight={600} color="tx3" numberOfLines={1}>
            {loanSubline(loan)}
          </UiText>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <UiText size={16} weight={700}>
            {vnd(loan.outstanding)}
          </UiText>
          <UiText size={11} weight={700} color="tx3">
            {done ? "đã xong" : outstandingCaption(loan.direction)}
          </UiText>
        </View>
      </View>
      <PaidBar pct={paidPercent(loan)} />
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <UiText size={13} weight={700} color="tx2" style={{ flexShrink: 1 }}>
          {`Đã trả ${vnd(loan.repaid)} / ${vnd(loan.principal)}`}
        </UiText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <UiIcon name={due.icon} size={17} color={due.color} />
          <UiText size={13} weight={700} color={due.color}>
            {due.text}
          </UiText>
        </View>
      </View>
    </Pressable>
  );
}

/** Một dòng trong "Các lần ghi". */
export function EntryRow({
  row,
  first,
}: {
  row: EntryRowModel;
  first: boolean;
}) {
  const { palette } = useJarsUi();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: palette.bd,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 11,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor:
            row.tone === "inc" ? tint(palette.inc, 0.18) : palette.s3,
        }}
      >
        <UiIcon
          name={row.icon}
          size={20}
          color={row.tone === "inc" ? "inc" : "tx2"}
        />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <UiText size={14} weight={700} numberOfLines={1}>
          {row.title}
        </UiText>
        <UiText size={12} color="tx3" numberOfLines={1}>
          {row.sub}
        </UiText>
      </View>
      <UiText size={14} weight={700} color={row.tone}>
        {row.amountText}
      </UiText>
    </View>
  );
}

/**
 * Khung sheet: mobile là bottom sheet, desktop là hộp thoại giữa màn
 * (cùng kiểu `BalanceSheet`). Nội dung chỉ dựng khi `visible`.
 */
export function LoanSheet({
  visible,
  wide,
  title,
  onClose,
  children,
  footer,
  overlay,
  rootRef,
  onRootLayout,
}: {
  visible: boolean;
  wide: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Phần dính đáy (vd bàn phím tính). */
  footer?: ReactNode;
  /** Popover chọn ngày/giờ vẽ đè lên sheet. */
  overlay?: ReactNode;
  rootRef?: RefObject<ViewRef | null>;
  onRootLayout?: (height: number) => void;
}) {
  const { palette } = useJarsUi();
  useSheetEscapeDismiss(visible, onClose);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={wide ? "fade" : "slide"}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {visible ? (
        <View
          style={{
            flex: 1,
            justifyContent: wide ? "center" : "flex-end",
            alignItems: wide ? "center" : "stretch",
            padding: wide ? 24 : 0,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={onClose}
            style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
          />
          <View
            ref={rootRef}
            collapsable={false}
            onLayout={(e) => onRootLayout?.(e.nativeEvent.layout.height)}
            accessibilityViewIsModal
            role="dialog"
            aria-label={title}
            style={
              wide
                ? {
                    width: "100%",
                    maxWidth: 420,
                    maxHeight: "92%",
                    borderRadius: radius.dialog,
                    borderWidth: 1,
                    borderColor: palette.bd,
                    backgroundColor: palette.bg,
                    overflow: "hidden",
                  }
                : {
                    width: "100%",
                    maxHeight: "94%",
                    borderTopLeftRadius: 26,
                    borderTopRightRadius: 26,
                    borderTopWidth: 1,
                    borderTopColor: palette.bd,
                    backgroundColor: palette.bg,
                    overflow: "hidden",
                  }
            }
          >
            <ScrollColumn
              bottom={{ gap: 16 }}
              contentContainerStyle={{
                paddingTop: 10,
                paddingHorizontal: 16,
                gap: 12,
              }}
            >
              {wide ? null : (
                <View
                  style={{
                    alignSelf: "center",
                    width: 40,
                    height: 5,
                    borderRadius: 999,
                    backgroundColor: palette.s3,
                  }}
                />
              )}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <UiText
                  size={18}
                  weight={700}
                  accessibilityRole="header"
                  numberOfLines={2}
                  style={{ flex: 1 }}
                >
                  {title}
                </UiText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đóng"
                  onPress={onClose}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: palette.s2,
                  }}
                >
                  <UiIcon name="close" size={22} color="tx" />
                </Pressable>
              </View>
              {children}
            </ScrollColumn>
            {footer}
            {overlay}
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

/** Khung xương danh sách Mượn · nợ: 2 thẻ tổng + tiêu đề + 4 thẻ khoản. */
export function LoansSkeleton({ wide }: { wide: boolean }) {
  return (
    <View
      accessibilityLabel="Đang tải"
      accessibilityRole="progressbar"
      style={{ gap: 12 }}
    >
      <View style={{ flexDirection: "row", gap: 10 }}>
        {[0, 1].map((i) => (
          <SkeletonBox
            key={i}
            tone="s1"
            bordered
            borderRadius={18}
            style={{ flex: 1, minWidth: 0, padding: 14, gap: 8 }}
          >
            <SkeletonBox width="62%" height={11} borderRadius={5} tone="s2" />
            <SkeletonBox width="78%" height={22} borderRadius={7} tone="s3" />
            <SkeletonBox width="48%" height={11} borderRadius={5} tone="s2" />
          </SkeletonBox>
        ))}
      </View>
      <SkeletonBox width={116} height={13} borderRadius={6} tone="s2" />
      <View
        style={{
          flexDirection: wide ? "row" : "column",
          flexWrap: "wrap",
          gap: wide ? 12 : 10,
        }}
      >
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={
              wide ? { width: "48.5%", minWidth: 260, flexGrow: 1 } : undefined
            }
          >
            <SkeletonBox
              tone="s1"
              bordered
              borderRadius={20}
              style={{ padding: 14, gap: 10 }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <SkeletonBox
                  width={36}
                  height={36}
                  borderRadius={12}
                  tone="s2"
                />
                <View style={{ flex: 1, gap: 6 }}>
                  <SkeletonBox
                    width="56%"
                    height={15}
                    borderRadius={6}
                    tone="s3"
                  />
                  <SkeletonBox
                    width="38%"
                    height={12}
                    borderRadius={5}
                    tone="s2"
                  />
                </View>
                <SkeletonBox
                  width={76}
                  height={16}
                  borderRadius={6}
                  tone="s3"
                />
              </View>
              <SkeletonBox
                width="100%"
                height={8}
                borderRadius={999}
                tone="s2"
              />
            </SkeletonBox>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Khung xương chi tiết một khoản mượn/nợ (thẻ tổng + nút hành động + lịch sử ghi). */
export function LoanDetailSkeleton() {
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
        style={{ padding: 16, gap: 12 }}
      >
        <SkeletonBox width="45%" height={12} borderRadius={5} tone="s2" />
        <SkeletonBox width="64%" height={36} borderRadius={10} tone="s3" />
        <SkeletonBox width="100%" height={10} borderRadius={999} tone="s2" />
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <SkeletonBox width="48%" height={13} borderRadius={6} tone="s2" />
          <SkeletonBox width={36} height={13} borderRadius={6} tone="s2" />
        </View>
        <SkeletonBox width="100%" height={42} borderRadius={14} tone="s2" />
      </SkeletonBox>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <SkeletonBox
          height={52}
          borderRadius={16}
          tone="s3"
          style={{ flex: 1 }}
        />
        <SkeletonBox
          height={52}
          borderRadius={16}
          tone="s2"
          style={{ flex: 1 }}
        />
      </View>
      <SkeletonBox
        tone="s1"
        bordered
        borderRadius={18}
        style={{ padding: 14, gap: 12 }}
      >
        {[0, 1].map((i) => (
          <View
            key={i}
            style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
          >
            <SkeletonBox width={34} height={34} borderRadius={11} tone="s2" />
            <View style={{ flex: 1, gap: 5 }}>
              <SkeletonBox width="48%" height={13} borderRadius={5} tone="s3" />
              <SkeletonBox width="30%" height={11} borderRadius={5} tone="s2" />
            </View>
            <SkeletonBox width={70} height={14} borderRadius={6} tone="s3" />
          </View>
        ))}
      </SkeletonBox>
    </View>
  );
}
