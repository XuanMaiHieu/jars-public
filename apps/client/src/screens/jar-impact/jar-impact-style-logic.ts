import { tint } from "../jars/jar-shared";
import type { JarImpactModel } from "./jar-impact-logic";

type Chip = Pick<JarImpactModel, "showNegNote" | "goalChipText" | "isClosed">;
type BorderPalette = { warn: string; acc: string; bd: string };

export function jarImpactBorderColor(
  chip: Chip,
  palette: BorderPalette,
): string {
  if (chip.isClosed) return palette.bd;
  if (chip.showNegNote) return tint(palette.warn, 0.4);
  if (chip.goalChipText) return palette.acc;
  return palette.bd;
}
