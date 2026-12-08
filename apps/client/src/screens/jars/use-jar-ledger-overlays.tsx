import type { JarDetail } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { useRouter } from "expo-router";
import { useState } from "react";
import { userMessage } from "../../data/errors";
import { useIncomeRules, useSetTransactionJar } from "../../data/queries";
import { JarOverrideSheet } from "../jar-impact/jar-impact-chip";
import { IncomeSplitSheet } from "./income-split-sheet";
import type { LedgerDetailAction } from "./jar-ledger-detail-logic";
import { JarLedgerDetailSheet } from "./jar-ledger-detail-sheet";
import type { JarLedgerRow } from "./jars-logic";
import type { PendingIncomeSplitRequest } from "./pending-split-store";
import { useJarAssignments } from "./use-jar-assignments";
import { useJarDetailIncomeTxs } from "./use-jar-detail-income-txs";
import { useJarMap } from "./use-jar-map";

/** Quản lý các sheet tương tác từ sổ giao dịch của chi tiết hũ. */
export function useJarLedgerOverlays({
  jar,
  month,
  onNavigateJar,
}: {
  jar: JarDetail | undefined;
  month: string;
  onNavigateJar: (jarId: string) => void;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const jarsMapInfo = useJarMap();
  const rulesQuery = useIncomeRules();
  const setTxJar = useSetTransactionJar();
  const jarAssign = useJarAssignments(month);
  const incomeTransactionsById = useJarDetailIncomeTxs(jar, month);

  const [selectedRow, setSelectedRow] = useState<JarLedgerRow | null>(null);
  const [resplitReq, setResplitReq] =
    useState<PendingIncomeSplitRequest | null>(null);
  const [overrideTx, setOverrideTx] = useState<{
    txId: string;
    categoryId: string;
    categoryName: string;
  } | null>(null);

  const handleAction = (action: LedgerDetailAction) => {
    setSelectedRow(null);
    if (action.kind === "close") return;
    if (action.kind === "open-jar") {
      onNavigateJar(action.jarId);
      return;
    }
    if (action.kind === "reverse-transfer") {
      router.push({
        pathname: "/hu/form",
        params: {
          screen: "chuyen",
          from: action.fromJarId,
          to: action.toJarId,
          amount: String(action.amount),
          note: action.note,
        },
      });
      return;
    }
    if (action.kind === "open-tx") {
      router.push(`/giao-dich/${action.txId}`);
      return;
    }
    if (action.kind === "resplit-income") {
      setResplitReq({
        txId: action.txId,
        categoryName: action.categoryName,
        amount: action.amount,
        isResplit: true,
      });
      return;
    }
    if (action.kind === "change-expense-jar") {
      setOverrideTx({
        txId: action.txId,
        categoryId: action.categoryId,
        categoryName: action.categoryName,
      });
    }
  };

  const defaultOverrideJarId = overrideTx
    ? (jarAssign.categoryJarMap.get(overrideTx.categoryId) ?? null)
    : null;
  const selectedOverrideJarId = overrideTx
    ? (jarAssign.txOverrideMap.get(overrideTx.txId) ?? defaultOverrideJarId)
    : null;

  const nodes = (
    <>
      {jar ? (
        <JarLedgerDetailSheet
          visible={selectedRow !== null}
          row={selectedRow}
          jar={jar}
          allJarsById={jarsMapInfo.map}
          incomeTransactionsById={incomeTransactionsById}
          incomeRules={rulesQuery.data ?? []}
          onAction={handleAction}
          onClose={() => setSelectedRow(null)}
        />
      ) : null}
      {resplitReq ? (
        <IncomeSplitSheet
          key={`resplit:${resplitReq.txId}`}
          request={resplitReq}
          onClose={() => setResplitReq(null)}
        />
      ) : null}
      {overrideTx ? (
        <JarOverrideSheet
          visible
          categoryName={overrideTx.categoryName}
          jars={jarAssign.selectableExpenseJars}
          selectedJarId={selectedOverrideJarId}
          defaultJarId={defaultOverrideJarId}
          onSelect={(targetJarId) => {
            setTxJar.mutate(
              { transactionId: overrideTx.txId, jarId: targetJarId },
              {
                onSuccess: () => {
                  const destName =
                    jarAssign.selectableExpenseJars.find(
                      (j) => j.id === (targetJarId ?? defaultOverrideJarId),
                    )?.name ?? "hũ mặc định";
                  showToast({
                    message:
                      targetJarId === null
                        ? `Đã đưa về ${destName}`
                        : `Đã chuyển khoản chi sang ${destName}`,
                    tone: "success",
                  });
                },
                onError: (e) =>
                  showToast({ message: userMessage(e), tone: "error" }),
              },
            );
          }}
          onClose={() => setOverrideTx(null)}
        />
      ) : null}
    </>
  );

  const openRow = (row: JarLedgerRow) => {
    if (row.investmentId) router.push(`/dau-tu/${row.investmentId}`);
    else setSelectedRow(row);
  };
  return { openRow, nodes };
}
