type AssignmentDetail = {
  id: string;
  categoryIds: readonly string[];
  transactions: readonly { id: string; overridden: boolean }[];
};

export type JarAssignmentOptions =
  | string
  | {
      month?: string | undefined;
      includeGoalOverrides?: boolean | undefined;
    };

export function resolveJarAssignmentOptions(input?: JarAssignmentOptions) {
  return {
    month: typeof input === "string" ? input : input?.month,
    includeGoalOverrides:
      typeof input === "string" ? true : (input?.includeGoalOverrides ?? true),
  };
}

export function flattenOpenJars<T extends { children: readonly T[] }>(
  topJars: readonly T[],
): T[] {
  const flat: T[] = [];
  for (const jar of topJars) {
    flat.push(jar);
    for (const child of jar.children) flat.push(child);
  }
  return flat;
}

export function jarDetailTargets<T extends { kind: string }>(
  jars: readonly T[],
  includeGoalOverrides: boolean,
): T[] {
  return includeGoalOverrides
    ? [...jars]
    : jars.filter((jar) => jar.kind === "spend");
}

export function mapJarAssignments(
  details: readonly (AssignmentDetail | undefined)[],
) {
  const categoryJarMap = new Map<string, string>();
  const txOverrideMap = new Map<string, string>();
  for (const detail of details) {
    if (!detail) continue;
    for (const categoryId of detail.categoryIds)
      categoryJarMap.set(categoryId, detail.id);
    for (const tx of detail.transactions) {
      if (tx.overridden) txOverrideMap.set(tx.id, detail.id);
    }
  }
  return { categoryJarMap, txOverrideMap };
}
