import type { JarView } from "@jars/core";
import { vnd } from "./jar-shared";

export interface TransferQuickOption {
  amount: number;
  label: string;
}

export interface TransferPreview {
  fromAfter: number;
  toAfter: number;
  quickOptions: TransferQuickOption[];
  error: string | null;
}

export function buildTransferPreview(params: {
  fromJar: JarView | null;
  toJar: JarView | null;
  amount: number;
}): TransferPreview {
  const { fromJar, toJar, amount } = params;
  const quickOptions: TransferQuickOption[] = [];
  if (toJar && toJar.balance < 0) {
    const fill = Math.abs(toJar.balance);
    quickOptions.push({ amount: fill, label: `Bù đủ ${vnd(fill)}` });
  }
  quickOptions.push(
    { amount: 500_000, label: "500.000" },
    { amount: 1_000_000, label: "1.000.000" },
  );

  let error: string | null = null;
  if (!fromJar || !toJar) {
    error = "Chọn hai hũ để chuyển.";
  } else if (fromJar.id === toJar.id) {
    error = "Chọn hai hũ khác nhau.";
  } else if (!(amount > 0)) {
    error = "Nhập số tiền lớn hơn 0.";
  }

  return {
    fromAfter: (fromJar?.balance ?? 0) - amount,
    toAfter: (toJar?.balance ?? 0) + amount,
    quickOptions,
    error,
  };
}
