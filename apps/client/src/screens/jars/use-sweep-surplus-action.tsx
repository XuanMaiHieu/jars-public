import type { JarDetail, JarView } from "@jars/core";
import { Pressable, UiIcon, UiText, useJarsUi } from "@jars/ui/components";
import { useMemo, useState } from "react";
import { tint } from "./jar-shared";
import { computeSweepSurplusModel } from "./sweep-surplus-logic";
import { SweepSurplusSheet } from "./sweep-surplus-sheet";

/**
 * PA 5 Header Quick Pill (`[potted_plant] Dồn 1,2tr` / `Dồn dư`) và sheet
 * chuyển tiền dư về hũ Tăng trưởng cho chi tiết hũ chi tiêu.
 */
export function useSweepSurplusAction({
  jar,
  jarsMap,
  month,
}: {
  jar: JarDetail | undefined;
  jarsMap: ReadonlyMap<string, JarView>;
  month: string;
}) {
  const { palette } = useJarsUi();
  const [open, setOpen] = useState(false);

  const savingJar = useMemo(() => {
    const savings = [...jarsMap.values()]
      .filter((j) => j.kind === "saving" && j.status !== "closed")
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
    return savings[0] ?? null;
  }, [jarsMap]);

  const model = useMemo(() => {
    if (!jar) return null;
    return computeSweepSurplusModel({ jar, savingJar, month });
  }, [jar, savingJar, month]);

  const pill =
    jar && savingJar && model ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${model.pillLabel} về ${savingJar.name}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          height: 34,
          paddingHorizontal: 10,
          borderRadius: 999,
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          borderWidth: 1,
          borderColor: model.emphasized ? tint(palette.ok, 0.35) : palette.bd,
          backgroundColor: pressed
            ? palette.s3
            : model.emphasized
              ? tint(palette.ok, 0.14)
              : palette.s2,
        })}
      >
        <UiIcon
          name="potted_plant"
          size={16}
          color={model.emphasized ? "ok" : "tx2"}
        />
        <UiText
          size={12}
          weight={700}
          color={model.emphasized ? "ok" : "tx2"}
          numberOfLines={1}
        >
          {model.pillLabel}
        </UiText>
      </Pressable>
    ) : null;

  const sheet =
    jar && savingJar && model ? (
      <SweepSurplusSheet
        visible={open}
        jar={jar}
        savingJar={savingJar}
        model={model}
        onClose={() => setOpen(false)}
      />
    ) : null;

  return { pill, sheet };
}
