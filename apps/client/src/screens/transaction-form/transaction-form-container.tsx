import { monthOf, nowIso } from "@jars/core";
import { Button, EmptyState } from "@jars/ui/components";
import { View } from "react-native";
import { userMessage } from "../../data/errors";
import { useMonth } from "../../data/queries";
import { screenState } from "../../ui/screen-state";
import { TransactionForm } from "./transaction-form";
import { TransactionFormSkeleton } from "./transaction-skeletons";

export interface TransactionFormContainerProps {
  /** Id giao dịch cần sửa, hoặc "new" để thêm mới. */
  id: string;
  /** Tháng `YYYY-MM` chứa giao dịch; thiếu thì lấy tháng hiện tại. */
  month?: string | undefined;
  /** Hũ được chọn sẵn khi mở form chi từ mục tiêu. */
  initialJarId?: string | undefined;
  /** Gọi khi lưu/xoá xong hoặc đóng: màn chứa quay về hoặc đóng panel. */
  onDone: () => void;
  topInset?: number | undefined;
  /** Chừa khoảng dưới cho tấm bàn phím (inset thanh điều hướng). */
  bottomInset?: number | undefined;
  /** "screen" (mặc định, mobile) hoặc "panel" (cột phải desktop). */
  variant?: "screen" | "panel" | undefined;
}

function EditLoader({
  id,
  month,
  onDone,
  topInset,
  bottomInset,
  variant,
}: TransactionFormContainerProps) {
  const { data, error, isPending, isError, isFetching, refetch } = useMonth(
    month ?? monthOf(nowIso()),
  );
  const found = data?.transactions.find((t) => t.id === id);
  const viewState = screenState({
    isPending,
    isError,
    isFetching,
    data,
    isEmpty: () => !found,
  });

  if (viewState === "loading") {
    return <TransactionFormSkeleton variant={variant} topInset={topInset} />;
  }
  if (viewState === "error") {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 16, gap: 12 }}>
        <EmptyState
          tone="error"
          icon="cloud_off"
          title="Không tải được giao dịch"
          description={userMessage(error)}
          actionLabel="Thử lại"
          actionIcon="refresh"
          onAction={() => {
            void refetch();
          }}
        />
        <Button
          label="Quay lại"
          variant="secondary"
          iconName="arrow_back"
          fullWidth
          onPress={onDone}
        />
      </View>
    );
  }
  if (viewState === "empty" || !found) {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 16, gap: 12 }}>
        <EmptyState
          icon="search_off"
          title="Không tìm thấy giao dịch"
          description="Giao dịch này không tồn tại hoặc đã bị xoá."
          actionLabel="Quay lại"
          actionIcon="arrow_back"
          onAction={onDone}
        />
      </View>
    );
  }
  return (
    <TransactionForm
      key={found.id}
      transaction={found}
      onDone={onDone}
      topInset={topInset}
      bottomInset={bottomInset}
      variant={variant}
    />
  );
}

/**
 * Điểm gắn form cho cả màn riêng (mobile) lẫn panel bên phải (desktop, A-07):
 * `<TransactionFormContainer id={id} month={month} onDone={...} />`.
 * Đổi `id` thì nên đặt `key={id}` để form dựng lại với dữ liệu mới.
 */
export function TransactionFormContainer(props: TransactionFormContainerProps) {
  if (props.id === "new") {
    return (
      <TransactionForm
        initialJarId={props.initialJarId}
        onDone={props.onDone}
        topInset={props.topInset}
        bottomInset={props.bottomInset}
        variant={props.variant}
      />
    );
  }
  return <EditLoader {...props} />;
}
