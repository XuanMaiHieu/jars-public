import type { JarView } from "@jars/core";
import { UiText } from "@jars/ui/components";
import { JAR_OVERRIDE_LABELS, jarOverrideGoalStatus } from "./jar-impact-logic";

export function JarOverrideStatus({
  jar,
  isDefault,
}: {
  jar: JarView;
  isDefault: boolean;
}) {
  if (isDefault)
    return (
      <UiText size={11} weight={700} color="tx3">
        {JAR_OVERRIDE_LABELS.defaultCategory}
      </UiText>
    );
  const status = jarOverrideGoalStatus(
    jar.kind,
    jar.progress?.cycles?.effectiveStatus,
  );
  return status ? (
    <UiText size={11} weight={700} color="ok">
      {status}
    </UiText>
  ) : null;
}
