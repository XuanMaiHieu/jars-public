import { type DataService, formatVnDate, formatVnd } from "@jars/core";
import { Dialog, type ToastOptions } from "@jars/ui/components";
import type { QueryClient } from "@tanstack/react-query";
import { userMessage } from "../../data/errors";
import type { MonthRow } from "../../data/queries";
import { invalidateDataQueries } from "../../data/query-keys";

const UNDO_TOAST_MS = 6000;

async function runDeleteTransaction(p: {
  transaction: MonthRow;
  service: Pick<DataService, "restoreTransaction">;
  qc: QueryClient;
  removeMutate: (id: string) => Promise<void>;
  staleNotice: (occurredAts: string[]) => Promise<string | null>;
  showToast: (opts: ToastOptions | string) => void;
  onError: (msg: string) => void;
  onCancel: () => void;
  onDeleted: () => void;
}) {
  try {
    await p.removeMutate(p.transaction.id);
  } catch (e) {
    p.onCancel();
    p.onError(userMessage(e));
    return;
  }
  p.onCancel();
  const deletedId = p.transaction.id;
  const notice = await p.staleNotice([p.transaction.occurredAt]);
  p.showToast({
    message: notice ? `Đã xoá giao dịch. ${notice}` : "Đã xoá giao dịch",
    actionLabel: "Hoàn tác",
    durationMs: UNDO_TOAST_MS,
    onAction: () => {
      p.service
        .restoreTransaction(deletedId)
        .then(() => invalidateDataQueries(p.qc))
        .then(() => p.showToast("Đã hoàn tác"))
        .catch((e: unknown) =>
          p.showToast({ message: userMessage(e), tone: "error" }),
        );
    },
  });
  p.onDeleted();
}

/** Hộp thoại xác nhận xoá giao dịch kèm undo toast. */
export function TransactionDeleteDialog(p: {
  visible: boolean;
  transaction: MonthRow | undefined;
  type: "income" | "expense";
  loading: boolean;
  service: Pick<DataService, "restoreTransaction">;
  qc: QueryClient;
  removeMutate: (id: string) => Promise<void>;
  staleNotice: (occurredAts: string[]) => Promise<string | null>;
  showToast: (opts: ToastOptions | string) => void;
  onError: (msg: string) => void;
  onCancel: () => void;
  onDeleted: () => void;
}) {
  if (!p.transaction) return null;
  const tx = p.transaction;
  const sign = p.type === "income" ? "+" : "−";
  const description = `${sign}${formatVnd(tx.amount)} · ${tx.category.name} · ${formatVnDate(tx.occurredAt, "short").slice(0, 5)}. Giao dịch sẽ biến mất ở web, Android và Google Sheet sau lần đồng bộ tới.`;

  return (
    <Dialog
      visible={p.visible}
      variant="danger"
      title="Xoá giao dịch này?"
      description={description}
      confirmLabel="Xoá"
      loading={p.loading}
      onCancel={p.onCancel}
      onConfirm={() => void runDeleteTransaction({ ...p, transaction: tx })}
    />
  );
}
