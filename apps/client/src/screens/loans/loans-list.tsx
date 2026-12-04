import {
  breakpoints,
  responsiveCardGridColumns,
  responsiveCardGridFillerCount,
  responsiveCardGridItemStyle,
} from "@jars/ui";
import {
  EmptyState,
  PageTransition,
  Pressable,
  UiIcon,
  UiText,
} from "@jars/ui/components";
import { useMemo, useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { userMessage } from "../../data/errors";
import { useLoanCandidates, useLoans } from "../../data/queries";
import { screenState } from "../../ui/screen-state";
import { SectionTitle } from "../jars/jar-parts";
import { ConvertSheet } from "./convert-sheet";
import { bannerDetail, groupLoans, loanTotals, totalsSub } from "./loans-logic";
import {
  ConvertBanner,
  LoanCard,
  LoansSkeleton,
  TotalCard,
} from "./loans-parts";

/**
 * Nội dung tab "Mượn · nợ" (V2MuonNo): hai thẻ tổng, banner chuyển dữ liệu cũ,
 * nhóm Đang mở / Đã xong. `selectedId` tô thẻ đang mở trong panel (desktop).
 */
export function LoansList({
  selectedId,
  onOpen,
  onAdd,
}: {
  selectedId?: string | null | undefined;
  onOpen: (id: string) => void;
  onAdd: () => void;
}) {
  const { width } = useWindowDimensions();
  const wide = Platform.OS === "web" && width >= breakpoints.desktop;
  const gridColumns = responsiveCardGridColumns(width);
  const loans = useLoans();
  const candidates = useCandidatesSafe();
  const [doneOpen, setDoneOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);

  const state = screenState({
    isPending: loans.isPending,
    isError: loans.isError,
    isFetching: loans.isFetching,
    data: loans.data,
  });
  const groups = useMemo(() => groupLoans(loans.data ?? []), [loans.data]);
  const totals = useMemo(() => loanTotals(loans.data ?? []), [loans.data]);

  if (state === "error") {
    return (
      <View style={{ paddingVertical: 24 }}>
        <EmptyState
          tone="error"
          icon="cloud_off"
          title="Không tải được mượn · nợ"
          description={userMessage(loans.error)}
          actionLabel="Thử lại"
          actionIcon="refresh"
          onAction={() => {
            void loans.refetch();
          }}
        />
      </View>
    );
  }
  if (state === "loading") {
    return <LoansSkeleton wide={wide} />;
  }

  const banner =
    candidates.length > 0 ? (
      <ConvertBanner
        count={candidates.length}
        detail={bannerDetail(candidates)}
        onPress={() => setConvertOpen(true)}
      />
    ) : null;
  // Same `key` in both branches (empty state ↔ list): the first conversion
  // flips the branch, and a remount would drop the pending mutation's
  // callbacks (sheet stuck open, no undo toast).
  const sheet = (
    <ConvertSheet
      key="convert-sheet"
      visible={convertOpen}
      candidates={candidates}
      wide={wide}
      onClose={() => setConvertOpen(false)}
    />
  );

  if ((loans.data?.length ?? 0) === 0) {
    return (
      <View style={{ gap: 12 }}>
        {banner}
        <EmptyState
          icon="handshake"
          title="Chưa có khoản mượn · nợ nào"
          description="Ghi lại tiền bạn cho người khác mượn hoặc đi vay. Chỉ đổi Số dư, không tính vào Thu/Chi."
          actionLabel="Thêm khoản"
          actionIcon="add"
          onAction={onAdd}
        />
        {sheet}
      </View>
    );
  }

  const card = (l: (typeof groups.open)[number]) => (
    <View key={l.id} style={responsiveCardGridItemStyle(width)}>
      <LoanCard
        loan={l}
        selected={wide && l.id === selectedId}
        onPress={() => onOpen(l.id)}
      />
    </View>
  );

  return (
    <PageTransition variant="content" transitionKey={state}>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <TotalCard
            icon="call_received"
            iconColor="inc"
            label="Người khác nợ bạn"
            amount={totals.owedToMe}
            sub={totalsSub(totals.owedToMePeople, totals.owedToMeNearest)}
          />
          <TotalCard
            icon="call_made"
            iconColor="exp"
            label="Bạn đang nợ"
            amount={totals.iOwe}
            sub={totalsSub(totals.iOwePeople, totals.iOweNearest)}
          />
        </View>
        <UiText size={12} color="tx3" style={{ paddingHorizontal: 4 }}>
          Mượn/nợ chỉ đổi Số dư, không tính vào Thu/Chi, Thống kê hay Hũ.
        </UiText>
        {banner}
        <SectionTitle label={`Đang mở · ${groups.open.length}`} />
        {groups.open.length === 0 ? (
          <UiText size={13} color="tx3" align="center">
            Không còn khoản nào đang mở.
          </UiText>
        ) : (
          <View
            style={{
              flexDirection: gridColumns === 2 ? "row" : "column",
              flexWrap: "wrap",
              gap: gridColumns === 2 ? 12 : 10,
            }}
          >
            {groups.open.map(card)}
            {responsiveCardGridFillerCount(groups.open.length, width) === 1 ? (
              <View
                key="open-filler"
                style={responsiveCardGridItemStyle(width)}
              />
            ) : null}
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: doneOpen }}
          accessibilityLabel={`Đã xong, ${groups.done.length} khoản`}
          onPress={() => setDoneOpen((v) => !v)}
          style={{
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 4,
          }}
        >
          <UiText
            size={13}
            weight={700}
            color="tx3"
            style={{ textTransform: "uppercase", letterSpacing: 0.6 }}
          >
            {`Đã xong · ${groups.done.length}`}
          </UiText>
          <UiIcon
            name={doneOpen ? "expand_less" : "expand_more"}
            size={22}
            color="tx3"
          />
        </Pressable>
        {doneOpen ? (
          groups.done.length === 0 ? (
            <UiText size={13} color="tx3" align="center">
              Chưa có khoản nào trả xong.
            </UiText>
          ) : (
            <View
              style={{
                flexDirection: gridColumns === 2 ? "row" : "column",
                flexWrap: "wrap",
                gap: gridColumns === 2 ? 12 : 10,
              }}
            >
              {groups.done.map(card)}
              {responsiveCardGridFillerCount(groups.done.length, width) ===
              1 ? (
                <View
                  key="done-filler"
                  style={responsiveCardGridItemStyle(width)}
                />
              ) : null}
            </View>
          )
        ) : null}
        {sheet}
      </View>
    </PageTransition>
  );
}

/** Banner chỉ hiện khi có kết quả; lỗi tải gợi ý thì im lặng (không chặn danh sách). */
function useCandidatesSafe() {
  const q = useLoanCandidates();
  return q.data ?? [];
}
