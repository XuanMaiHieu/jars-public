import type { JarDetail } from "@jars/core";
import { useToast } from "@jars/ui/components";
import { useState } from "react";
import { userMessage } from "../../data/errors";
import { useJars, useUpdateJar } from "../../data/queries";
import { CloseGoalSheet } from "./close-goal-sheet";
import type { CloseGoalDest } from "./close-goal-sheet-logic";

export function useCloseGoalAction(onDone: () => void) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const updateJar = useUpdateJar();
  const jarsQuery = useJars();
  const { showToast } = useToast();

  const resolveDest = (jar: JarDetail): CloseGoalDest => {
    const parent = jar.parentId
      ? jarsQuery.data?.jars.find((j) => j.id === jar.parentId)
      : undefined;
    if (parent) {
      return {
        kind: "parent",
        name: parent.name,
        icon: parent.icon,
        color: parent.color,
      };
    }
    return {
      kind: "unallocated",
      name: "Chưa chia",
      icon: null,
      color: null,
    };
  };

  const dialog = (jar: JarDetail | undefined) =>
    jar ? (
      <CloseGoalSheet
        visible={confirmOpen}
        name={jar.name}
        balance={jar.balance}
        totalSpent={jar.totalSpent ?? jar.monthSpent}
        dest={resolveDest(jar)}
        loading={updateJar.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          updateJar.mutate(
            { id: jar.id, patch: { status: "closed" } },
            {
              onSuccess: () => {
                setConfirmOpen(false);
                showToast({
                  message: `Đã đóng mục tiêu “${jar.name}”`,
                  tone: "success",
                });
                onDone();
              },
              onError: (e) => {
                setConfirmOpen(false);
                showToast({ message: userMessage(e), tone: "error" });
              },
            },
          );
        }}
      />
    ) : null;

  return { open: () => setConfirmOpen(true), dialog };
}
